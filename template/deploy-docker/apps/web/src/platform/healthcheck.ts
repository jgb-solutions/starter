/**
 * The image's HEALTHCHECK (Dockerfile): `/app/server --healthcheck`. The image holds only the compiled
 * server (scripts/compile.ts), with no shell, curl or bun, so the binary checks itself: it asks
 * /api/health on its own port, which reads the database (a static file would answer even with a broken
 * database), and exits 0 when it answers 2xx, 1 otherwise. It never starts a second server.
 */
export async function healthcheck(
  port = process.env.PORT || '3000',
  get: (url: string, init: RequestInit) => Promise<Response> = fetch,
): Promise<0 | 1> {
  try {
    // Under the HEALTHCHECK's 5 s timeout, so a hung server reports unhealthy instead of timing out.
    const response = await get(`http://127.0.0.1:${port}/api/health`, { signal: AbortSignal.timeout(4000) })
    return response.ok ? 0 : 1
  } catch {
    return 1
  }
}
