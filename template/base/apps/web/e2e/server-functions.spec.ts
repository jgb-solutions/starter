import { expect, open, test } from './fixtures'

/** src/start.ts: with such a file, Start no longer adds its own guard against calls from other sites. */
test('another site can’t call a server function', async ({ page, request }) => {
  await open(page, '/privacy')
  const [answer] = await Promise.all([
    page.waitForResponse((response) => response.url().includes('/_serverFn/')),
    page.getByRole('banner').getByRole('link').first().click(),
  ])
  expect(answer.status()).toBe(200)
  const from = (site: string) => request.get(answer.url(), { headers: { 'sec-fetch-site': site, 'x-tsr-serverfn': 'true' } })
  expect((await from('same-origin')).status()).toBe(200)
  expect((await from('cross-site')).status()).toBe(403)
})
