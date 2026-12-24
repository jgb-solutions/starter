import { absoluteUrl } from '@__APP_SLUG__/core/site'
import { expect, open, test } from './fixtures'

/** Share buttons: plain links to each platform with the page's canonical URL, plus copy link. */
test('share buttons link to each platform with the page URL', async ({ page }) => {
  await open(page, '/')
  const url = encodeURIComponent(absoluteUrl('/'))
  for (const name of ['WhatsApp', 'Facebook', 'X', 'Telegram', 'LinkedIn']) {
    const href = await page.getByRole('link', { name: `Share on ${name}` }).getAttribute('href')
    expect(href, name).toContain(url)
  }
  await expect(page.getByRole('link', { name: 'Share by email' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Copy link' })).toBeVisible()
})

test('on a phone the share buttons stand in two even rows of four', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'share', { value: () => Promise.resolve() })
  })
  for (const width of [320, 360, 390]) {
    await page.setViewportSize({ width, height: 800 })
    await open(page, '/')
    await expect(page.locator('.share-btn')).toHaveCount(8)
    const tops = await page
      .locator('.share-btn')
      .evaluateAll((buttons) => buttons.map((button) => Math.round(button.getBoundingClientRect().top)))
    const rows = [...new Set(tops)].map((top) => tops.filter((other) => other === top).length)
    expect(rows, `${width}`).toEqual([4, 4])
  }
})
