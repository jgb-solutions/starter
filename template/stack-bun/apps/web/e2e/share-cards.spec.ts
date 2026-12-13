import { expect, test } from './fixtures'

/** Share cards drawn by the server (src/server/share-cards.ts), through the compiled executable. */
test('a known share card is a 1200×630 PNG, cached for a year', async ({ request }) => {
  const response = await request.get('/og/fr/page/home.png')
  expect(response.status()).toBe(200)
  expect(response.headers()['content-type']).toBe('image/png')
  expect(response.headers()['cache-control']).toBe('public, max-age=31536000, immutable')
  const png = await response.body()
  expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([1200, 630])
})

test('an unknown page gets the default card, cached for an hour only', async ({ request }) => {
  const response = await request.get('/og/en/page/no-such-page.png')
  expect(response.status()).toBe(200)
  expect(response.headers()['content-type']).toBe('image/png')
  expect(response.headers()['cache-control']).toBe('public, max-age=3600')
})
