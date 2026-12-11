import * as Sentry from '@sentry/tanstackstart-react'
import { scrubBreadcrumb, scrubEvent } from '@__APP_SLUG__/core/error-scrub'
import { errorTunnelSettings } from './server/error-tunnel'

/**
 * Server-side error reporting, in production and only when SENTRY_DSN is set (Dokploy's Environment
 * tab). Imported first by src/server.ts so it's ready before any request.
 */
if (process.env.NODE_ENV === 'production' && process.env.SENTRY_DSN) {
  Sentry.init({
    dsn: process.env.SENTRY_DSN,
    environment: 'production',
    // The image's commit (Dockerfile: GIT_SHA build argument from CI).
    release: process.env.GIT_SHA || undefined,
    tracesSampleRate: 0,
    // The Access service token when SENTRY_DSN is the tracker's public address (src/server/error-tunnel.ts).
    transportOptions: { headers: errorTunnelSettings().headers },
    // Collect nothing about the person: no user info (incl. IP), cookies, bodies or query params.
    dataCollection: {
      userInfo: false,
      cookies: false,
      httpHeaders: { request: { allow: ['user-agent'] }, response: false },
      httpBodies: [],
      urlQueryParams: false,
    },
    beforeSend: (event) => scrubEvent(event),
    beforeBreadcrumb: (crumb) => scrubBreadcrumb(crumb),
  })
}
