import AxeBuilder from '@axe-core/playwright'
import type { Page } from '@playwright/test'
import { expect, open, test } from './fixtures'
import { signInAsAdmin } from './auth-helpers'

/**
 * The account and admin pages aren't in pages.ts (they're noindex), so they get the same
 * accessibility and phone-width checks here. Admin pages are checked signed in as the E2E admin.
 */
const PUBLIC = ['/sign-in', '/sign-up']
const SIGNED_IN = ['/account', '/admin', '/admin/users']

async function expectAccessible(page: Page) {
  const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze()
  const serious = results.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical')
  expect(serious.map((v) => `${v.id}: ${v.help} → ${v.nodes.map((n) => n.target.join(' ')).join(' | ')}`)).toEqual([])
}

/** One h1 per page (the SEO rule; the layout and shared components must not add one). */
async function expectOneH1(page: Page) {
  await expect(page.locator('h1')).toHaveCount(1)
}

async function expectFitsScreen(page: Page) {
  const { pageWidth, screenWidth } = await page.evaluate(() => ({
    pageWidth: document.documentElement.scrollWidth,
    screenWidth: window.screen.width,
  }))
  expect(pageWidth).toBeLessThanOrEqual(screenWidth)
}

for (const path of PUBLIC) {
  test(`no serious accessibility issues on ${path}`, async ({ page }) => {
    await open(page, path)
    await expectAccessible(page)
    await expectOneH1(page)
  })
  test(`${path} fits a phone screen @mobile`, async ({ page }) => {
    await open(page, path)
    await expectFitsScreen(page)
  })
}

// One test per page: axe on three signed-in pages, after signing in, didn't fit one 30-second test on a
// 2-CPU CI runner once admin:promote went through cf on Node .
for (const path of SIGNED_IN) {
  test(`${path} signed in: accessible, one h1, noindex`, async ({ page }) => {
    await signInAsAdmin(page)
    await open(page, path)
    await expectAccessible(page)
    await expectOneH1(page)
    await expect(page.locator('meta[name="robots"]').first()).toHaveAttribute('content', /noindex/)
  })
}

test('admin pages fit a phone screen @mobile', async ({ page }) => {
  await signInAsAdmin(page)
  for (const path of SIGNED_IN) {
    await open(page, path)
    await expectFitsScreen(page)
  }
})
