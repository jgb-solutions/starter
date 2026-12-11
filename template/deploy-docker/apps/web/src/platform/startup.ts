import { definePlugin } from 'nitro'
import { startMetrics } from './app-metrics'
import { warmUp } from './warm-up'

/**
 * Runs once when the server starts, before it takes requests (a Nitro plugin, vite.config.ts): opens
 * the database and applies pending migrations (src/platform/warm-up.ts). Without it they waited for
 * the first request that needed the database, so a broken migration shipped "healthy" (seen in a real app,
 * 2026-11-16). A failure stops the process: the container never turns healthy, and a rolling deploy
 * keeps the old one.
 */
export default definePlugin(async () => {
  // GET /metrics on METRICS_PORT, from boot (src/platform/app-metrics.ts).
  startMetrics()
  try {
    await warmUp()
  } catch (error) {
    console.error('startup failed: the server will not start', error)
    process.exit(1)
  }
})
