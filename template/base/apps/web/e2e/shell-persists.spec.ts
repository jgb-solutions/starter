import { expect, open, test } from './fixtures'

/**
 * The page frame (header, footer) is mounted once in the root route and stays mounted while client
 * navigation swaps only the page inside <main>. If a page wraps itself in <Layout> again, the header
 * becomes a new element on every click (search boxes reset, menus and ads flash), and this test fails.
 */
test('the header and footer stay mounted while navigating', async ({ page }) => {
  await open(page, '/')
  await page.evaluate(() => {
    document.querySelector('header')?.setAttribute('data-shell-mark', 'kept')
    document.querySelector('footer')?.setAttribute('data-shell-mark', 'kept')
  })

  await page.getByRole('contentinfo').getByRole('link', { name: 'Privacy' }).click()
  await expect(page).toHaveURL(/\/privacy$/)
  await expect(page.locator('header[data-shell-mark="kept"]')).toHaveCount(1)
  await expect(page.locator('footer[data-shell-mark="kept"]')).toHaveCount(1)

  await page.getByRole('banner').getByRole('link').first().click()
  await expect(page).toHaveURL(/\/$/)
  await expect(page.locator('header[data-shell-mark="kept"]')).toHaveCount(1)
})
