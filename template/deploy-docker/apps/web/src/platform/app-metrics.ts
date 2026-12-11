import { type AppMetrics, createAppMetrics, metricsPort, startMetricsServer } from './metrics'

/**
 * This app's metrics (src/platform/metrics.ts). On in production when METRICS_PORT is set (the image
 * sets 9464); off in dev and E2E, where nothing listens and no timer runs. The helpers count either way.
 *   appMetrics.timeUpstream('deezer', () => fetch(…))   appMetrics.timeJob('refresh', run)
 *   appMetrics.countCache('pages', hit)
 * One instance per process, kept on globalThis: Nitro's startup plugin and the server entry can end up
 * in separate bundles, and they must count into the same registry.
 */
const holder = globalThis as typeof globalThis & { __appMetrics?: AppMetrics }
export const appMetrics = (holder.__appMetrics ??= createAppMetrics({
  app: process.env.METRICS_APP || '__APP_SLUG__',
  version: process.env.GIT_SHA || 'dev',
}))

export const metricsOn = process.env.NODE_ENV === 'production' && process.env.E2E !== '1' && metricsPort() !== undefined

/** Starts the /metrics server and the memory and event-loop sampling, once (src/platform/startup.ts). */
export function startMetrics(): void {
  if (!metricsOn || globalThis.__metricsStarted) return
  globalThis.__metricsStarted = true
  startMetricsServer(appMetrics.registry, metricsPort())
  appMetrics.watchProcess()
}

declare global {
  var __metricsStarted: boolean | undefined
}
