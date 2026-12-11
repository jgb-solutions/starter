import { createFileRoute } from '@tanstack/react-router'
import { forwardEnvelope } from '@__APP_SLUG__/core/error-tunnel'
import { errorTunnelSettings } from '@/server/error-tunnel'

/**
 * The browser's error reports (Sentry SDK `tunnel: '/api/errors'`, src/lib/sentry-client.ts): the
 * server forwards each envelope to the error tracker (packages/core/src/error-tunnel.ts). This is the
 * Sentry protocol, not our API, so it isn't an oRPC procedure. Off (404) until SENTRY_DSN is set.
 */
export const Route = createFileRoute('/api/errors')({
  server: {
    handlers: {
      POST: ({ request }) => forwardEnvelope(request, errorTunnelSettings()),
    },
  },
})
