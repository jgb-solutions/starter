import { createTranslator } from '@jgb-solutions/kit/i18n'
import { LOCALE_NAMES, LOCALES, type Locale, localizedPath } from '@__APP_SLUG__/core/locales'
import { en } from '@__APP_SLUG__/core/messages/en'
import { es } from '@__APP_SLUG__/core/messages/es'
import { fr } from '@__APP_SLUG__/core/messages/fr'
import { absoluteUrl } from '@__APP_SLUG__/core/site'
import { BASE_URL } from './env'
import { expect, open, test } from './fixtures'
import { PAGES } from './pages'

/** Three languages (docs/I18N.md): English at the plain address, the others under /fr and /es. */
const translators = {
  en: createTranslator('en', en),
  fr: createTranslator('fr', fr),
  es: createTranslator('es', es),
} satisfies Record<Locale, unknown>

test('each language shows its own text from the catalog', async ({ page }) => {
  for (const locale of LOCALES) {
    await open(page, localizedPath('/privacy', locale))
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(translators[locale]('privacy.title'))
    await expect(page.locator('html')).toHaveAttribute('lang', locale)
  }
  // The frame too: the footer link and the skip link.
  await open(page, '/fr')
  await expect(page.getByRole('contentinfo').getByRole('link', { name: translators.fr('layout.privacy') })).toBeVisible()
  await expect(page.getByRole('heading', { name: translators.fr('home.itemsHeading') })).toBeVisible()
})

test('/en/… is a permanent redirect to the plain address', async ({ request }) => {
  const response = await request.get('/en/privacy', { maxRedirects: 0 })
  expect(response.status()).toBe(301)
  expect(new URL(response.headers().location ?? '', absoluteUrl('/')).pathname).toBe('/privacy')
})

test('an unknown language code is a missing page', async ({ request }) => {
  expect((await request.get('/xx/privacy')).status()).toBe(404)
  // A language kit knows but this app doesn't offer (packages/core/src/locales.ts) is missing too.
  expect((await request.get('/ht/privacy')).status()).toBe(404)
})

test('the language switcher links to the same page in each language', async ({ page }) => {
  for (const path of PAGES) {
    for (const current of LOCALES) {
      await open(page, localizedPath(path, current))
      const switcher = page.getByRole('navigation', { name: translators[current]('layout.language') })
      for (const code of LOCALES) {
        const link = switcher.getByRole('link', { name: LOCALE_NAMES[code] })
        await expect(link).toHaveAttribute('href', localizedPath(path, code))
        await expect(link).toHaveAttribute('hreflang', code)
      }
      await expect(switcher.locator('[aria-current="true"]')).toHaveText(LOCALE_NAMES[current])
    }
  }
})

test('the sitemap lists /fr/privacy with its language alternates', async ({ request }) => {
  const sitemap = await (await request.get('/sitemap.xml')).text()
  const entry = (sitemap.match(/<url>[\s\S]*?<\/url>/g) ?? []).find((url) => url.includes(`<loc>${absoluteUrl('/fr/privacy')}</loc>`))
  expect(entry, '/fr/privacy entry').toBeDefined()
  for (const locale of LOCALES) {
    expect(entry).toContain(`hreflang="${locale}" href="${absoluteUrl(localizedPath('/privacy', locale))}"`)
  }
  expect(entry).toContain(`hreflang="x-default" href="${absoluteUrl('/privacy')}"`)
})

test.describe('the language rule, for a French browser', () => {
  test.use({ locale: 'fr-FR' })

  test('an unprefixed English page moves to French once, and remembers it', async ({ page, context }) => {
    await open(page, '/privacy')
    await expect(page).toHaveURL(/\/fr\/privacy$/)
    await expect(page.locator('html')).toHaveAttribute('lang', 'fr')
    const cookie = (await context.cookies()).find((c) => c.name === 'locale')
    expect(cookie?.value).toBe('fr')
  })

  test('a prefixed address is always honoured', async ({ page }) => {
    await open(page, '/es/privacy')
    await expect(page.locator('html')).toHaveAttribute('lang', 'es')
    await page.waitForLoadState('networkidle')
    await expect(page).toHaveURL(/\/es\/privacy$/)
  })

  test('a saved English choice stays English', async ({ page, context }) => {
    await context.addCookies([{ name: 'locale', value: 'en', url: BASE_URL }])
    await open(page, '/privacy')
    await page.waitForLoadState('networkidle')
    await expect(page).toHaveURL(/\/privacy$/)
    await expect(page.locator('html')).toHaveAttribute('lang', 'en')
  })

  test('choosing English in the footer keeps the visitor on English pages', async ({ page }) => {
    await open(page, '/privacy')
    await expect(page).toHaveURL(/\/fr\/privacy$/)
    await page.getByRole('contentinfo').getByRole('link', { name: 'English' }).click()
    await expect(page).toHaveURL(/\/privacy$/)
    await open(page, '/')
    await page.waitForLoadState('networkidle')
    await expect(page.locator('html')).toHaveAttribute('lang', 'en')
  })
})

test.describe('the language rule, for an English browser', () => {
  test.use({ locale: 'en-US' })

  test('stays on the English page', async ({ page }) => {
    await open(page, '/privacy')
    await page.waitForLoadState('networkidle')
    await expect(page).toHaveURL(/\/privacy$/)
  })
})
