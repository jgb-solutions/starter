/**
 * Checks the live site the way search engines see it: the raw HTML of every page in sitemap.xml
 * (not the page after JavaScript runs). Run it after each deploy:
 *
 *   bun run seo:live                          # SITE.url
 *   bun run seo:live https://preview.example  # another host (canonical URLs must still use SITE.url)
 *   bun run seo:live --all                    # fetch every sitemap page, not a sample
 *
 * Every sitemap entry's URL and lastmod are checked. Large catalogs (thousands of channel or
 * product pages) fetch the first 30 entries (the fixed and section pages) plus a random 300 of the
 * rest; --all fetches them all.
 *
 * It checks robots.txt, a lastmod on every sitemap URL, and on each page: a 200 status, one h1,
 * its own title and description, the canonical and og:url, share tags, JSON-LD that parses, alt
 * text on every image. An unknown path must return 404. e2e/seo.spec.ts checks the same before
 * deploying; this catches what only shows up in production (wrong SITE.url, redirects, CDN caching).
 */
import { SITE } from '@__APP_SLUG__/core/site'

const args = process.argv.slice(2)
const fetchAll = args.includes('--all')
const base = (args.find((arg) => !arg.startsWith('--')) ?? SITE.url).replace(/\/$/, '')
const FIRST = 30
const SAMPLE = 300
const problems: string[] = []
const fail = (where: string, message: string) => problems.push(`${where}: ${message}`)

async function get(path: string) {
  const res = await fetch(`${base}${path}`, { redirect: 'manual' })
  return { status: res.status, text: await res.text() }
}

const attr = (tag: string, name: string) => new RegExp(`\\b${name}="([^"]*)"`).exec(tag)?.[1]?.replace(/&amp;/g, '&')
const meta = (html: string, key: 'name' | 'property', value: string) =>
  (html.match(/<meta\b[^>]*>/g) ?? []).filter((tag) => attr(tag, key) === value).map((tag) => attr(tag, 'content') ?? '')

const titles = new Set<string>()
const descriptions = new Set<string>()

function checkPage(path: string, url: string, html: string) {
  if (!/<html[^>]*\blang="[^"]+"/.test(html)) fail(path, 'no <html lang>')
  const h1s = html.match(/<h1\b/g)?.length ?? 0
  if (h1s !== 1) fail(path, `${h1s} h1 (expected 1)`)

  const title = /<title>([^<]*)<\/title>/.exec(html)?.[1]?.trim()
  if (!title) fail(path, 'no title')
  else if (titles.has(title)) fail(path, `title used by another page: "${title}"`)
  else titles.add(title)

  const [description] = meta(html, 'name', 'description')
  if (!description) fail(path, 'no meta description')
  else if (descriptions.has(description)) fail(path, 'description used by another page')
  else descriptions.add(description)

  const canonical = (html.match(/<link\b[^>]*rel="canonical"[^>]*>/g) ?? []).map((tag) => attr(tag, 'href'))
  if (canonical.length !== 1 || canonical[0] !== url) fail(path, `canonical should be ${url}, got ${JSON.stringify(canonical)}`)
  if (meta(html, 'property', 'og:url')[0] !== url) fail(path, `og:url should be ${url}`)
  for (const property of ['og:title', 'og:description']) if (!meta(html, 'property', property)[0]) fail(path, `no ${property}`)
  if (!meta(html, 'name', 'twitter:card')[0]) fail(path, 'no twitter:card')
  if (SITE.xHandle && meta(html, 'name', 'twitter:site')[0] !== SITE.xHandle) fail(path, `twitter:site should be ${SITE.xHandle}`)

  for (const match of html.matchAll(/<script[^>]*type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g)) {
    try {
      JSON.parse(match[1])
    } catch {
      fail(path, 'JSON-LD does not parse')
    }
  }
  for (const tag of html.match(/<img\b[^>]*>/g) ?? [])
    if (attr(tag, 'alt') === undefined) fail(path, `image without alt: ${tag.slice(0, 80)}`)
}

const robots = await get('/robots.txt')
if (robots.status !== 200 || !robots.text.includes('Sitemap:')) fail('/robots.txt', 'missing, or no Sitemap: line')

const sitemap = await get('/sitemap.xml')
const urls = sitemap.text.match(/<url>[\s\S]*?<\/url>/g) ?? []
if (sitemap.status !== 200 || urls.length === 0) fail('/sitemap.xml', 'missing or empty')

const pages: string[] = []
for (const entry of urls) {
  const loc = /<loc>([^<]+)<\/loc>/.exec(entry)?.[1] ?? ''
  if (!/<lastmod>\d{4}-\d{2}-\d{2}/.test(entry)) fail(loc, 'no lastmod date')
  if (!loc.startsWith(SITE.url)) fail(loc, `not on ${SITE.url}`)
  else pages.push(loc)
}

// The first entries, then a random sample of the rest (or everything with --all).
const rest = pages.slice(FIRST)
for (let i = rest.length - 1; i > 0; i--) {
  const j = Math.floor(Math.random() * (i + 1))
  ;[rest[i], rest[j]] = [rest[j], rest[i]]
}
const checked = fetchAll ? pages : [...pages.slice(0, FIRST), ...rest.slice(0, SAMPLE)]

for (const loc of checked) {
  const path = loc.slice(SITE.url.length) || '/'
  const page = await get(path)
  if (page.status !== 200) fail(path, `status ${page.status}`)
  else checkPage(path, loc, page.text)
}

const missing = await get('/this-page-does-not-exist-404-check')
if (missing.status !== 404) fail('unknown path', `status ${missing.status} (expected 404)`)

if (problems.length) {
  console.error(`✘ SEO check failed on ${base}:\n${problems.map((p) => `  - ${p}`).join('\n')}`)
  process.exit(1)
}
console.log(
  `✓ SEO check passed on ${base}: ${checked.length} pages fetched${checked.length < pages.length ? ` (sample of ${pages.length}; --all for every one)` : ''}`,
)
