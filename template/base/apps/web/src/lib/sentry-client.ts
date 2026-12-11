import { captureException, init } from '@sentry/tanstackstart-react'
import { scrubBreadcrumb, scrubEvent } from '@__APP_SLUG__/core/error-scrub'

/** The browser SDK. Loaded lazily by error-reporting.ts, only in production with a DSN. */
export function initSentry(dsn: string) {
  init({
    dsn,
    // Reports go to our own server (src/routes/api/errors.ts), which forwards them to the error
    // tracker: no third-party origin in the CSP, not dropped by ad blockers, no visitor IP passed on.
    tunnel: '/api/errors',
    environment: 'production',
    // Errors only: no performance tracing, no session replay.
    tracesSampleRate: 0,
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
    // Noise that isn't ours: browser extensions and a harmless Chrome layout warning.
    denyUrls: [/extensions?\//i, /^chrome(-extension)?:\/\//i, /^moz-extension:\/\//i, /^safari(-web)?-extension:\/\//i],
    ignoreErrors: ['ResizeObserver loop limit exceeded', 'ResizeObserver loop completed with undelivered notifications'],
  })
  return { captureException }
}
