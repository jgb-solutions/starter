import { expect, open, test } from './fixtures'

/**
 * The loading bar (src/components/NavigationProgress.tsx) shows only when a load is slow (over
 * 200 ms) and never on a fast one. The slow case holds back the page code the next page needs,
 * which every variant loads on navigation (each route is its own chunk).
 */
const bar = 'div[role="progressbar"][aria-label="Loading page"]'

test('a slow page load shows the loading bar, which goes once the page is there', async ({ page }) => {
  await open(page, '/')
  await page.route('**/assets/*.js', async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 1500))
    await route.continue()
  })

  await page.getByRole('contentinfo').getByRole('link', { name: 'Privacy' }).click()
  await expect(page.locator(bar)).toBeVisible()
  await expect(page.locator('main[aria-busy="true"]')).toHaveCount(1)

  await expect(page.getByRole('heading', { level: 1, name: 'Privacy policy' })).toBeVisible()
  await expect(page.locator(bar)).toHaveCount(0)
  await expect(page.locator('main[aria-busy]')).toHaveCount(0)
})

test('a fast page load never shows the loading bar', async ({ page }) => {
  await open(page, '/')
  // A fast load is one whose page code is already here, as the router's preload on hover gives
  // visitors. Load both pages' code first: a first fetch on a busy 2-CPU CI runner can pass 200 ms,
  // and then the bar is right to show (the slow case above covers that).
  await page.getByRole('contentinfo').getByRole('link', { name: 'Privacy' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Privacy policy' })).toBeVisible()
  await page.getByRole('banner').getByRole('link').first().click()
  await expect(page).toHaveURL(/\/$/)
  await page.waitForLoadState('networkidle')

  // Remember whether the bar ever appeared, however briefly.
  await page.evaluate((selector) => {
    const seen = { value: false }
    ;(window as unknown as { __progressSeen: typeof seen }).__progressSeen = seen
    new MutationObserver(() => {
      if (document.querySelector(selector)) seen.value = true
    }).observe(document.body, { childList: true, subtree: true })
  }, bar)

  await page.getByRole('contentinfo').getByRole('link', { name: 'Privacy' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Privacy policy' })).toBeVisible()
  await page.getByRole('banner').getByRole('link').first().click()
  await expect(page).toHaveURL(/\/$/)
  // Past the 200 ms threshold, so a bar that was going to show would have.
  await page.waitForTimeout(400)

  expect(await page.evaluate(() => (window as unknown as { __progressSeen: { value: boolean } }).__progressSeen.value)).toBe(false)
})
