import { expect, test } from './fixtures'

/** Per-person pages and signed-in visitors are never stored by a shared cache (src/server/private-pages.ts). */
test('a signed-in visitor gets private, no-store', async ({ request }) => {
  const response = await request.get('/privacy', { headers: { cookie: '__session=test' } })
  expect(response.headers()['cache-control']).toBe('private, no-store')
  expect(response.headers()['cloudflare-cdn-cache-control']).toBeUndefined()
  expect(response.headers()['vercel-cdn-cache-control']).toBeUndefined()
})
