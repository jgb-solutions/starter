import { expect, test } from './fixtures'

/** Cache headers on TanStack-on-Bun with Docker (src/server/cache-policy.ts, vite.config.ts). */
test('pages are revalidated by browsers, kept and tagged for the edge', async ({ request }) => {
  const response = await request.get('/privacy')
  const headers = response.headers()
  expect(headers['cache-control']).toBe('public, max-age=0, must-revalidate')
  expect(headers['cloudflare-cdn-cache-control']).toMatch(/max-age=\d+, stale-while-revalidate=\d+/)
  expect(headers['cache-tag']).toContain('route:/{-$locale}/privacy')
})

test('non-hashed public files revalidate in browsers and stay long at the edge', async ({ request }) => {
  const response = await request.get('/favicon.svg')
  expect(response.ok()).toBe(true)
  const headers = response.headers()
  expect(headers['cache-control']).toBe('public, max-age=0, must-revalidate')
  expect(headers['cloudflare-cdn-cache-control']).toMatch(/max-age=\d+/)
  expect(headers['etag'] ?? headers['last-modified']).toBeTruthy()
})

test('hashed files are immutable', async ({ page, request }) => {
  await page.goto('/')
  const file = await page.locator('link[href^="/assets/"][href$=".js"], link[href^="/assets/"][href$=".css"]').first().getAttribute('href')
  const response = await request.get(file ?? '')
  expect(response.headers()['cache-control']).toContain('max-age=31536000')
})
