import { env } from 'cloudflare:workers'
import { accessHeaders, type ErrorTunnelSettings } from '@__APP_SLUG__/core/error-tunnel'

/** A string setting from the Worker's env, or undefined (secrets aren't in the generated types). */
function setting(name: string): string | undefined {
  const value: unknown = Reflect.get(env, name)
  return typeof value === 'string' && value ? value : undefined
}

/**
 * Where the error tunnel (/api/errors) and the server SDK (src/server.ts) send reports. Workers can't
 * reach a private network, so SENTRY_DSN uses the tracker's public address, whose ingest path only lets in
 * requests with the Cloudflare Access service token (Worker secrets ERRORS_ACCESS_CLIENT_ID and
 * ERRORS_ACCESS_CLIENT_SECRET).
 */
export const errorTunnelSettings = (): ErrorTunnelSettings => ({
  dsn: setting('SENTRY_DSN'),
  headers: accessHeaders(setting('ERRORS_ACCESS_CLIENT_ID'), setting('ERRORS_ACCESS_CLIENT_SECRET')),
})
