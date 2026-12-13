import { alternates, LOCALES, localizedPath } from '@__APP_SLUG__/core/locales'
import { absoluteUrl, SITE } from '@__APP_SLUG__/core/site'
import { expect, test } from './fixtures'
import { LOCALIZED_PAGES, PAGES } from './pages'

/**
 * Search engines and link previews: every page has one h1, its own title and description, a
 * canonical URL and share tags, and valid JSON-LD, in every language: each language's address is its
 * own canonical and names the page in every language (hreflang). Pages built with seo()
 * (src/lib/seo.ts) pass.
 */
for (const { path, locale, url } of LOCALIZED_PAGES) {
  test(`search and share tags on ${url}`, async ({ page }) => {
    await page.goto(url)
    const tags = await page.evaluate(() => {
      const meta = (key: string) => document.querySelector(`meta[name="${key}"], meta[property="${key}"]`)?.getAttribute('content') ?? null
      return {
        h1: document.querySelectorAll('h1').length,
        title: document.title,
        description: meta('description'),
        canonical: document.querySelector('link[rel="canonical"]')?.getAttribute('href') ?? null,
        ogTitle: meta('og:title'),
        ogDescription: meta('og:description'),
        ogUrl: meta('og:url'),
        twitterCard: meta('twitter:card'),
        ogLocaleAlternates: document.querySelectorAll('meta[property="og:locale:alternate"]').length,
        lang: document.documentElement.lang,
        hreflangs: [...document.querySelectorAll('link[rel="alternate"][hreflang]')].map((link): [string, string] => [
          link.getAttribute('hreflang') ?? '',
          link.getAttribute('href') ?? '',
        ]),
        jsonLd: [...document.querySelectorAll('script[type="application/ld+json"]')].map((s) => s.textContent ?? ''),
      }
    })

    expect(tags.h1, 'exactly one h1').toBe(1)
    expect(tags.lang, 'html lang').toBe(locale)
    expect(tags.title.length, 'title length').toBeGreaterThan(0)
    expect(tags.title.length, 'title under 65 characters').toBeLessThanOrEqual(65)
    expect(tags.description, 'meta description').toBeTruthy()
    expect(tags.description!.length, 'description under 160 characters').toBeLessThanOrEqual(160)
    expect(tags.canonical, 'canonical URL').toBe(absoluteUrl(url))
    // en, fr, es, ht and x-default (English), each the same page in that language.
    expect(tags.hreflangs, 'hreflang alternates').toHaveLength(LOCALES.length + 1)
    expect(new Map(tags.hreflangs), 'hreflang alternates').toEqual(
      new Map(alternates(path, SITE.url).map(({ hreflang, href }) => [hreflang, href])),
    )
    expect(tags.ogUrl).toBe(tags.canonical)
    expect(tags.ogTitle).toBe(tags.title)
    expect(tags.ogDescription).toBe(tags.description)
    expect(tags.twitterCard).toBeTruthy()
    // One og:locale:alternate per other language (TanStack keeps only one without patches/README.md's patch).
    expect(tags.ogLocaleAlternates, 'og:locale:alternate tags').toBe(LOCALES.length - 1)
    for (const json of tags.jsonLd) expect(() => JSON.parse(json), 'JSON-LD parses').not.toThrow()
  })
}

test('every page has its own title and description, in each language', async ({ page }) => {
  // Duplicates compete with each other in search results. Per language: the same page in two
  // languages is meant to look alike (the home page's description is the project's own, translated
  // when the project is created).
  for (const locale of LOCALES) {
    const titles = new Map<string, string>()
    const descriptions = new Map<string, string>()
    for (const path of PAGES) {
      const url = localizedPath(path, locale)
      await page.goto(url)
      const title = await page.title()
      const description = (await page.locator('meta[name="description"]').getAttribute('content')) ?? ''
      expect(titles.get(title), `${url}: same title as ${titles.get(title)}`).toBeUndefined()
      expect(descriptions.get(description), `${url}: same description as ${descriptions.get(description)}`).toBeUndefined()
      titles.set(title, url)
      descriptions.set(description, url)
    }
  }
})

test('share images load at their declared size', async ({ page, request }) => {
  // WhatsApp, Facebook and X show a large preview only when the image loads and is ~1200×630.
  for (const { url: path, locale } of LOCALIZED_PAGES) {
    await page.goto(path)
    // querySelector, not locator(): a page without a share image must not wait for one.
    const { image, width } = await page.evaluate(() => ({
      image: document.querySelector('meta[property="og:image"]')?.getAttribute('content'),
      width: document.querySelector('meta[property="og:image:width"]')?.getAttribute('content'),
    }))
    if (!image) continue
    // A card from `bun run share-images` is in the page's own language (SITE.shareImage '/og/{locale}/…').
    if (new URL(image).pathname.startsWith('/og/'))
      expect(new URL(image).pathname, `${path}: the card in its language`).toMatch(new RegExp(`^/og/${locale}/`))
    const res = await request.get(new URL(image).pathname)
    expect(res.status(), `${path}: ${image}`).toBe(200)
    expect(res.headers()['content-type'], image).toMatch(/^image\/(jpeg|png)/)
    expect((await res.body()).length, `${image} under 300 KB`).toBeLessThan(300_000)
    expect(Number(width), `${path}: og:image:width`).toBeGreaterThanOrEqual(1200)
  }
})

test('the sitemap lists every page, each with a lastmod date', async ({ request }) => {
  const sitemap = await (await request.get('/sitemap.xml')).text()
  for (const path of PAGES)
    for (const locale of LOCALES) expect(sitemap, path).toContain(`<loc>${absoluteUrl(localizedPath(path, locale))}</loc>`)
  // lastmod tells search engines what changed since their last visit.
  const urls = sitemap.match(/<url>[\s\S]*?<\/url>/g) ?? []
  for (const url of urls) expect(url, 'lastmod').toMatch(/<lastmod>\d{4}-\d{2}-\d{2}<\/lastmod>/)
})
