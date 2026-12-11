import { accessHeaders, type ErrorTunnelSettings } from '@__APP_SLUG__/core/error-tunnel'

/**
 * Where the error tunnel (/api/errors) and the server SDK (src/instrument.server.ts) send reports.
 * On your own server, SENTRY_DSN can use the tracker's private (tailnet) address (docs: "Error reports" in the README), so
 * reports travel privately. A host off the tailnet uses the public address plus a Cloudflare
 * Access service token: ERRORS_ACCESS_CLIENT_ID and ERRORS_ACCESS_CLIENT_SECRET.
 */
export const errorTunnelSettings = (): ErrorTunnelSettings => ({
  dsn: process.env.SENTRY_DSN || undefined,
  headers: accessHeaders(process.env.ERRORS_ACCESS_CLIENT_ID, process.env.ERRORS_ACCESS_CLIENT_SECRET),
})
