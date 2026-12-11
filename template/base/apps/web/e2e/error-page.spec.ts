import { expect, open, test } from './fixtures'
import { SITE } from '@__APP_SLUG__/core/site'

/**
 * A page that fails to load shows its message inside the page frame (the router's
 * defaultErrorComponent, src/components/PageMessage.tsx): the header and footer stay mounted, and
 * "Try again" reloads the page once the problem has passed.
 */
test('a failed page keeps the header and footer, and "Try again" loads it', async ({ page }) => {
  await open(page, '/privacy')
  await page.evaluate(() => {
    document.querySelector('header')?.setAttribute('data-shell-mark', 'kept')
    document.querySelector('footer')?.setAttribute('data-shell-mark', 'kept')
  })

  // The home page's loader calls a server function: make it fail, as a lost connection would.
  await page.route('**/_serverFn/**', (route) => route.abort('failed'))
  await page.getByRole('banner').getByRole('link').first().click()

  await expect(page.getByRole('heading', { level: 1, name: 'Something went wrong' })).toBeVisible()
  await expect(page.locator('header[data-shell-mark="kept"]')).toHaveCount(1)
  await expect(page.locator('footer[data-shell-mark="kept"]')).toHaveCount(1)
  await expect(page).toHaveTitle(`Something went wrong · ${SITE.name}`)
  await expect(page.getByRole('link', { name: 'Back home' })).toBeVisible()

  await page.unroute('**/_serverFn/**')
  await page.getByRole('button', { name: 'Try again' }).click()
  await expect(page.getByRole('heading', { level: 1, name: SITE.name })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Something went wrong' })).toHaveCount(0)
  await expect(page.locator('header[data-shell-mark="kept"]')).toHaveCount(1)
})

test('a missing page has its own title, the frame and a way home, and is never indexed', async ({ page }) => {
  const response = await page.goto('/no-such-page-st1')
  expect(response?.status()).toBe(404)
  // The server-rendered HTML must carry it (crawlers skip JS); other attributes, like the CSP nonce, may follow.
  expect(await response?.text()).toMatch(/<meta name="robots" content="noindex, follow"[^>]*\/>/)
  await expect(page).toHaveTitle(`Page not found · ${SITE.name}`)
  await expect(page.getByRole('heading', { level: 1, name: 'Page not found' })).toBeVisible()
  await expect(page.getByRole('banner')).toBeVisible()
  await expect(page.getByRole('contentinfo')).toBeVisible()
  await expect(page.getByRole('link', { name: 'Back home' })).toBeVisible()
})

test('pages tell the browser they are dark', async ({ page }) => {
  await open(page, '/')
  expect(await page.evaluate(() => getComputedStyle(document.documentElement).colorScheme)).toBe('dark')
  await expect(page.locator('meta[name="theme-color"]')).toHaveAttribute('content', /^#[0-9a-f]{6}$/)
})
