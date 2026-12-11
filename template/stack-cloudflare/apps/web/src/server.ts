import * as Sentry from '@sentry/cloudflare'
import handler, { createServerEntry } from '@tanstack/react-start/server-entry'
import { scrubBreadcrumb, scrubEvent } from '@__APP_SLUG__/core/error-scrub'
import { type Csp, newNonce, securityHeaders } from '../security-headers'
import { errorTunnelSettings } from './server/error-tunnel'
import { isPerPerson, PRIVATE_HEADERS } from './server/private-pages'

/** Sources beyond security-headers.ts's base policy. */
const EXTRA_CSP: Csp = {
  // Cloudflare Web Analytics beacon (src/components/VisitorMetrics.tsx). The script itself is trusted
  // through its nonce; the host stays for browsers too old for nonces.
  'script-src': ['https://static.cloudflareinsights.com'],
  'connect-src': ['https://cloudflareinsights.com'],
}

/**
 * The default TanStack Start handler, plus the security headers in production builds. Per-person
 * pages and signed-in visitors get `private, no-store` (src/server/private-pages.ts), so no zone
 * cache rule or Workers Cache ever stores them.
 */
const entry = createServerEntry({
  async fetch(request: Request) {
    // A fresh nonce for this response: the page's scripts carry it (src/router.tsx), the header allows it.
    const nonce = newNonce()
    const response = await handler.fetch(request, { context: { nonce } })
    if (!import.meta.env.PROD) return response
    const headers = securityHeaders(EXTRA_CSP, { nonce })
    const secured = new Response(response.body, response)
    for (const [name, value] of Object.entries(headers)) {
      if (!secured.headers.has(name)) secured.headers.set(name, value)
    }
    const html = request.method === 'GET' && secured.headers.get('content-type')?.startsWith('text/html')
    if (html && isPerPerson(new URL(request.url).pathname, request.headers.get('cookie'))) {
      secured.headers.delete('cloudflare-cdn-cache-control')
      for (const [name, value] of Object.entries(PRIVATE_HEADERS)) secured.headers.set(name, value)
    }
    return secured
  },
})

/**
 * Unhandled server errors go to the error tracker when the SENTRY_DSN secret is set
 * (`bunx cf workers secrets update`, or the dashboard), through its Access-protected ingest path with the service token
 * (ERRORS_ACCESS_CLIENT_ID / _SECRET, src/server/error-tunnel.ts). Without SENTRY_DSN it stays off.
 */
export default Sentry.withSentry(
  (env: { SENTRY_DSN?: string }) => ({
    dsn: env.SENTRY_DSN || undefined,
    environment: 'production',
    tracesSampleRate: 0,
    transportOptions: { headers: errorTunnelSettings().headers },
    // Collect nothing about the person: no user info (incl. IP), cookies, bodies or query params;
    // of the headers only the browser name.
    dataCollection: {
      userInfo: false,
      cookies: false,
      httpHeaders: { request: { allow: ['user-agent'] }, response: false },
      httpBodies: [],
      urlQueryParams: false,
    },
    beforeSend: (event) => scrubEvent(event),
    beforeBreadcrumb: (crumb) => scrubBreadcrumb(crumb),
  }),
  entry as ExportedHandler<{ SENTRY_DSN?: string }>,
)
