import { SITE } from '@__APP_SLUG__/core/site'
import { expect, open, test } from './fixtures'

/** The icons and the web manifest the page head points to all load (made by `bun run brand:assets`). */
test('the favicons, touch icon and web manifest load', async ({ page, request }) => {
  await open(page, '/')
  const hrefs = await page
    .locator('link[rel="icon"], link[rel="apple-touch-icon"], link[rel="manifest"]')
    .evaluateAll((links) => links.map((link) => link.getAttribute('href') ?? ''))
  expect(hrefs).toEqual(expect.arrayContaining(['/favicon.ico', '/favicon.svg', '/apple-touch-icon.png', '/site.webmanifest']))
  for (const href of hrefs) expect((await request.get(href)).status(), href).toBe(200)

  const manifest = (await (await request.get('/site.webmanifest')).json()) as { name: string; icons: { src: string }[] }
  expect(manifest.name).toBe(SITE.name)
  for (const icon of manifest.icons) expect((await request.get(icon.src)).status(), icon.src).toBe(200)
})
