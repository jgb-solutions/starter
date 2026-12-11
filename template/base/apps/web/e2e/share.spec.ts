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
