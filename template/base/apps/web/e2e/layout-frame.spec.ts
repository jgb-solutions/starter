import { expect, open, test } from './fixtures'

test('keyboard users can skip past the header', async ({ page }) => {
  await open(page, '/privacy')
  await page.keyboard.press('Tab')
  const skip = page.getByRole('link', { name: 'Skip to content' })
  await expect(skip).toBeFocused()
  await expect(skip).toBeVisible()
  await page.keyboard.press('Enter')
  await expect(page.locator('#main')).toBeFocused()
})

test('the footer says who makes the site', async ({ page }) => {
  await open(page, '/privacy')
  const footer = page.getByRole('contentinfo')
  await expect(footer.getByRole('link', { name: 'A product of JGB Solutions' })).toHaveAttribute('href', 'https://jgb.solutions')
})
