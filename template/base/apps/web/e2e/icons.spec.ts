import { ICON_NAMES, ICONS_URL } from '../src/components/Icon'
import { expect, open, test } from './fixtures'

/** Every icon name has its <symbol> in public/icons.svg, and the sprite is served as SVG. */
test('the icon sprite holds every icon the code can ask for', async ({ request }) => {
  const response = await request.get(ICONS_URL)
  expect(response.status()).toBe(200)
  expect(response.headers()['content-type']).toContain('image/svg+xml')
  const sprite = await response.text()
  const ids = [...sprite.matchAll(/<symbol id="([^"]+)"/g)].map((match) => match[1])
  expect(ICON_NAMES.filter((name) => !ids.includes(name))).toEqual([])
})

test('share icons draw from the sprite and show', async ({ page }) => {
  await open(page, '/')
  const icon = page.getByRole('link', { name: 'Share on WhatsApp' }).locator('use')
  await expect(icon).toHaveAttribute('href', `${ICONS_URL}#whatsapp`)
  const box = await page.getByRole('link', { name: 'Share on WhatsApp' }).locator('svg').boundingBox()
  expect(box?.width).toBe(20)
})
