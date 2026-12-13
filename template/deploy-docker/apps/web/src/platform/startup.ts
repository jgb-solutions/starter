import { definePlugin } from 'nitro'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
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
  pointNitroAtPublicFiles()
  // GET /metrics on METRICS_PORT, from boot (src/platform/app-metrics.ts).
  startMetrics()
  try {
    await warmUp()
  } catch (error) {
    console.error('startup failed: the server will not start', error)
    process.exit(1)
  }
})

/**
 * In the compiled server (scripts/compile.ts), Nitro's own module lives inside the executable
 * (/$bunfs/root/…), and Nitro finds the static files from there ("../public"). They stay on disk in
 * .output/public, so point it at .output/server instead (Nitro reads this global on each static request,
 * nitro/runtime/internal/static). PUBLIC_DIR moves them, as in src/server.ts. A missed file would show as
 * a 404 on every /assets file: the image check (starter's check-variants) and the browser tests catch it.
 */
function pointNitroAtPublicFiles(): void {
  if (!Bun.isStandaloneExecutable) return
  const publicDir = process.env.PUBLIC_DIR ?? join(process.cwd(), '.output/public')
  Object.assign(globalThis, { __nitro_main__: pathToFileURL(join(publicDir, '../server/index.mjs')).href })
}
