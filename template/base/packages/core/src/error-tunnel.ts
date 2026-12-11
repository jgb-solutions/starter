/**
 * The error-report tunnel: the browser's Sentry SDK posts its envelopes to our own `/api/errors`
 * (the `tunnel` option), and the server forwards them to the error tracker (our Bugsink, which speaks
 * the Sentry protocol). Same origin, so no CSP entry, ad blockers don't drop reports, and the
 * tracker's ingest is never reached from browsers; visitors' IPs never reach it either.
 *
 * Only envelopes for our own project are forwarded (same key and project id as SENTRY_DSN), so the
 * route can't be used as an open proxy. Plain functions, so they're tested here and shared by both
 * stacks (each reads its own settings, see src/server/error-tunnel.ts).
 */

/** The largest envelope we forward. Error events are a few KB; attachments aren't sent. */
export const MAX_ENVELOPE_BYTES = 256 * 1024

export type ErrorTunnelSettings = {
  /** SENTRY_DSN: where the server sends reports (its host may be private, e.g. a tailnet name). */
  dsn: string | undefined
  /** Extra headers for the tracker, e.g. a Cloudflare Access service token (accessHeaders). */
  headers?: Record<string, string>
}

type Dsn = { origin: string; key: string; projectId: string }

/** `https://<key>@host[:port][/path]/<project id>` → its parts, or null when it isn't a DSN. */
export function parseDsn(dsn: string | undefined): Dsn | null {
  if (!dsn) return null
  try {
    const url = new URL(dsn)
    const parts = url.pathname.split('/').filter(Boolean)
    const projectId = parts.pop()
    if (!url.username || !projectId || !/^\d+$/.test(projectId)) return null
    const prefix = parts.length ? `/${parts.join('/')}` : ''
    return { origin: url.origin + prefix, key: decodeURIComponent(url.username), projectId }
  } catch {
    return null
  }
}

/** The tracker's envelope endpoint for a DSN. */
export function envelopeUrl(dsn: Dsn): string {
  return `${dsn.origin}/api/${dsn.projectId}/envelope/`
}

/** Cloudflare Access service-token headers, when both parts are set (Workers apps). */
export function accessHeaders(clientId: string | undefined, clientSecret: string | undefined): Record<string, string> {
  return clientId && clientSecret ? { 'CF-Access-Client-Id': clientId, 'CF-Access-Client-Secret': clientSecret } : {}
}

const plain = (status: number, body = '') =>
  new Response(body, { status, headers: { 'cache-control': 'no-store', 'content-type': 'text/plain' } })

/** The DSN in an envelope's first line (the SDK adds it when `tunnel` is set), or null. */
function envelopeDsn(body: Uint8Array): Dsn | null {
  const end = body.indexOf(10)
  const first = new TextDecoder().decode(end === -1 ? body : body.subarray(0, end))
  try {
    const header: unknown = JSON.parse(first)
    const dsn = header && typeof header === 'object' ? Reflect.get(header, 'dsn') : undefined
    return typeof dsn === 'string' ? parseDsn(dsn) : null
  } catch {
    return null
  }
}

/** Response headers worth passing back: they tell the SDK to slow down when the tracker is busy. */
const PASS_BACK = ['retry-after', 'x-sentry-rate-limits']

/**
 * Handles one POST to the tunnel route. 404 when reporting is off (no SENTRY_DSN), 413 when too big,
 * 400 for anything that isn't an envelope of ours, otherwise the tracker's answer (502 if it's down).
 */
export async function forwardEnvelope(
  request: Request,
  settings: ErrorTunnelSettings,
  fetcher: (input: string, init: RequestInit) => Promise<Response> = fetch,
): Promise<Response> {
  const ours = parseDsn(settings.dsn)
  if (!ours) return plain(404)
  if (Number(request.headers.get('content-length') ?? 0) > MAX_ENVELOPE_BYTES) return plain(413)
  const body = await request.arrayBuffer()
  if (body.byteLength > MAX_ENVELOPE_BYTES) return plain(413)
  const theirs = envelopeDsn(new Uint8Array(body))
  if (!theirs || theirs.key !== ours.key || theirs.projectId !== ours.projectId) return plain(400)

  let upstream: Response
  try {
    upstream = await fetcher(envelopeUrl(ours), {
      method: 'POST',
      body,
      headers: {
        ...settings.headers,
        'content-type': 'application/x-sentry-envelope',
        'x-sentry-auth': `Sentry sentry_version=7, sentry_key=${ours.key}, sentry_client=error-tunnel/1.0`,
      },
    })
  } catch {
    return plain(502)
  }
  const response = plain(upstream.status)
  for (const name of PASS_BACK) {
    const value = upstream.headers.get(name)
    if (value) response.headers.set(name, value)
  }
  return response
}
