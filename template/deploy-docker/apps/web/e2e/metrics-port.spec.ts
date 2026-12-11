import { expect, test } from './fixtures'

/**
 * Server metrics live on their own port (METRICS_PORT, 9464 in production: src/platform/metrics.ts),
 * which no domain reaches. The app's own port, the one Traefik and Cloudflare route to, never serves
 * them, under either path.
 */
test('the app port never serves the metrics', async ({ request }) => {
  for (const path of ['/metrics', '/api/metrics']) {
    const response = await request.get(path)
    expect(response.status(), path).toBe(404)
    const body = await response.text()
    expect(body, path).not.toContain('http_requests_total')
    expect(body, path).not.toContain('app_info')
  }
})
