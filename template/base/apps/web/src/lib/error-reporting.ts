/**
 * Browser error reporting with Sentry, in production builds only, and only when VITE_SENTRY_DSN is
 * set at build time (leave it empty to turn reporting off).
 *
 * The Sentry SDK (~30 KB) is loaded lazily once the page is idle, so it never slows the first
 * paint. Errors that happen before it's ready are queued here and sent once it loads.
 */
import { loadOptional } from './new-build'

type SentryApi = { captureException: (error: unknown) => unknown }

const DSN = import.meta.env.VITE_SENTRY_DSN as string | undefined
const enabled = import.meta.env.PROD && !!DSN

const queue: unknown[] = []
let sentry: SentryApi | null = null

/** Report an error caught by our own code (e.g. the root error screen). */
export function reportError(error: unknown) {
  if (!enabled) return
  if (sentry) sentry.captureException(error)
  else queue.push(error)
}

export function startErrorReporting() {
  if (!enabled || !DSN || typeof window === 'undefined') return
  const dsn = DSN
  const onError = (e: ErrorEvent) => queue.push(e.error ?? e.message)
  const onRejection = (e: PromiseRejectionEvent) => queue.push(e.reason)
  window.addEventListener('error', onError)
  window.addEventListener('unhandledrejection', onRejection)

  // Through loadOptional: blocked by an ad blocker isn't a new build, so no reload (lib/new-build.ts).
  const load = () =>
    loadOptional(() => import('./sentry-client'))
      .then((module) => {
        if (!module) return // Blocked (e.g. by an ad blocker) or offline: the site works the same without it.
        const { initSentry } = module
        // From here on Sentry's own handlers catch errors.
        window.removeEventListener('error', onError)
        window.removeEventListener('unhandledrejection', onRejection)
        sentry = initSentry(dsn)
        for (const error of queue.splice(0)) sentry.captureException(error)
      })
      .catch(() => {
        // Sentry failed to start: the site works the same.
      })

  if ('requestIdleCallback' in window) window.requestIdleCallback(load, { timeout: 5000 })
  else setTimeout(load, 3000)
}
