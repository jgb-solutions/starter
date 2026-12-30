import './instrument.server'
import { forTheLog } from '@jgb-solutions/kit/log'
import { wrapFetchWithSentry } from '@sentry/tanstackstart-react'
import handler, { createServerEntry } from '@tanstack/react-start/server-entry'
import { join } from 'node:path'
import { type Csp, newNonce, securityHeaders } from '../security-headers'
import { archiveAssets, archivedAsset } from './platform/assets'
import { appMetrics } from './platform/app-metrics'
import { createRouteLabel, procedureNames } from './platform/metrics'
import { purgeChangedAfterDeploy } from './platform/deploy-purge'
import { redis } from './platform/redis'
import { closeAll, createShutdown, jobTracker, onShutdown, signalTakeover } from './platform/shutdown'
import { pageCacheHeaders } from './server/cache-policy'
import { isPerPerson, PRIVATE_HEADERS } from './server/private-pages'
import { getRouter } from './router'
import { router as rpcRouter } from './server/rpc/router'

/**
 * The server entry (vite.config.ts), as production apps run it: TanStack Start's
 * handler with the security headers and edge cache headers, old builds' /assets files, unhandled errors sent to Sentry (src/instrument.server.ts), and
 * background jobs run in-process on their schedules by Bun.cron. Nitro's `bun` preset serves it with
 * Bun.serve; production runs it compiled into one executable (scripts/compile.ts, the Dockerfile).
 */
/** Sources beyond security-headers.ts's base policy. */
const EXTRA_CSP: Csp = {
  // Cloudflare Web Analytics beacon (src/components/VisitorMetrics.tsx). The script itself is trusted
  // through its nonce; the host stays for browsers too old for nonces.
  'script-src': ['https://static.cloudflareinsights.com'],
  'connect-src': ['https://cloudflareinsights.com'],
}

/**
 * Scheduled jobs: name → cron pattern (UTC, five fields or a nickname like `@daily`), run by Bun.cron. A
 * run never overlaps the last one of the same job: Bun schedules the next only once it has finished.
 * JOBS=off turns them all off: dev (.env.development), tests and a second instance.
 * Keep each job paced (small batches, a pause between them): SQLite has one writer at a time.
 */
const JOBS: Record<string, { pattern: string; run: () => Promise<void> }> = {
  // example: { pattern: '15 4 * * *', run: () => refreshSomething() },
}

const jobs = jobTracker()
const crons: Bun.CronJob[] = []

if (process.env.JOBS !== 'off') {
  for (const [name, job] of Object.entries(JOBS)) {
    crons.push(
      Bun.cron(
        job.pattern,
        async () => {
          try {
            await jobs.track(appMetrics.timeJob(name, job.run))
          } catch (error) {
            console.error(`job ${name} failed:`, forTheLog(error))
          }
        },
        { tz: 'UTC' },
      ),
    )
  }
}

/**
 * A stopping container (a deploy, a restart) keeps serving 5 s, lets the requests and jobs in flight
 * finish, closes the database and Dragonfly, and exits 0 within 12 s (src/platform/shutdown.ts),
 * inside the 25 s stop grace period (Dokploy's Swarm settings, docker-compose.yml). Production only: in dev, Ctrl+C stops at once.
 */
onShutdown('dragonfly', () => redis.close())
const adoptSignals =
  import.meta.env.PROD && process.env.E2E !== '1'
    ? signalTakeover(process, (handOver) =>
        createShutdown({
          stopJobs: () => crons.forEach((cron) => cron.stop()),
          handOver,
          running: jobs.running,
          close: () => closeAll(console.log),
          sleep: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
          exit: (code) => process.exit(code),
          log: console.log,
          serveFor: 5000,
          exitAfter: 12_000,
        }),
      )
    : () => undefined
// srvx (Nitro's server) registers its own signal handlers when it starts listening: adopt them then.
setTimeout(adoptSignals, 0)

/**
 * After a deploy (each start of a new build): keep this build's /assets files in the archive, then,
 * a little later so the edge refills from this server rather than the old one, purge at Cloudflare
 * only what changed (src/platform/deploy-purge.ts). The archive is off without ASSETS_ARCHIVE_DIR
 * (dev, E2E); the purge is off without CLOUDFLARE_ZONE_ID and CLOUDFLARE_PURGE_TOKEN.
 */
const ASSETS_ARCHIVE_DIR = process.env.ASSETS_ARCHIVE_DIR ?? ''
const PUBLIC_DIR = process.env.PUBLIC_DIR ?? join(process.cwd(), '.output/public')

async function afterDeploy(): Promise<void> {
  if (ASSETS_ARCHIVE_DIR) {
    const { buildId, copied, pruned } = await archiveAssets(join(PUBLIC_DIR, 'assets'), ASSETS_ARCHIVE_DIR)
    console.log(`assets archive: build ${buildId}, ${copied} new, ${pruned} pruned`)
  }
  const zoneId = process.env.CLOUDFLARE_ZONE_ID
  const token = process.env.CLOUDFLARE_PURGE_TOKEN
  if (!zoneId || !token) return
  await new Promise((resolve) => setTimeout(resolve, 15_000))
  const { tags, files, ok } = await purgeChangedAfterDeploy({
    publicDir: PUBLIC_DIR,
    routeChunksFile: process.env.ROUTE_CHUNKS_FILE ?? join(process.cwd(), 'dist-meta/route-chunks.json'),
    stateFile: process.env.DEPLOY_STATE_FILE ?? join(process.cwd(), 'data/deploy-state.json'),
    zoneId,
    token,
  })
  console.log(
    `edge purge after deploy: ${tags.length} tags, ${files.length} files${ok ? '' : ' (failed, retried next start)'}`,
    tags,
    files,
  )
}

if (import.meta.env.PROD && process.env.E2E !== '1') {
  afterDeploy().catch((error: unknown) => console.error('after-deploy tasks failed:', forTheLog(error)))
}

/**
 * Server metrics (src/platform/metrics.ts): with METRICS_PORT set (9464 in the image), a second server
 * on that port answers GET /metrics for vmagent; the app's own port never serves them. Each request
 * counts under its route id or RPC procedure name, never its raw path, so the series stay few.
 */
const routes = getRouter()
const routeLabel = createRouteLabel({
  match: (pathname) => {
    const found = routes.getMatchedRoutes(pathname)[2]
    return found && found.id !== '__root__' ? found.id : undefined
  },
  procedures: procedureNames(rpcRouter),
})

export default createServerEntry(
  wrapFetchWithSentry({
    fetch: (request: Request) => appMetrics.request(routeLabel(new URL(request.url).pathname), request.method, () => respond(request)),
  }),
)

async function respond(request: Request): Promise<Response> {
  adoptSignals()
  const { pathname } = new URL(request.url)
  // An earlier build's page code (a tab opened before the deploy, or HTML still at the edge).
  if (ASSETS_ARCHIVE_DIR && pathname.startsWith('/assets/')) {
    const archived = await archivedAsset(ASSETS_ARCHIVE_DIR, pathname, request.headers.get('accept-encoding') ?? '')
    if (archived) return archived
  }
  // A fresh nonce for this response: the page's scripts carry it (src/router.tsx), the header allows it.
  const nonce = newNonce()
  const response = await handler.fetch(request, { context: { nonce } })
  if (!import.meta.env.PROD) return response
  const headers = securityHeaders(EXTRA_CSP, { nonce })
  const secured = new Response(response.body, response)
  for (const [name, value] of Object.entries(headers)) {
    if (!secured.headers.has(name)) secured.headers.set(name, value)
  }
  // Pages: browsers revalidate, the edge keeps them per route and tags them for targeted purges
  // (src/server/cache-policy.ts). A page that set its own caching (or no-store) keeps it.
  const html = request.method === 'GET' && secured.headers.get('content-type')?.startsWith('text/html')
  // Per-person pages and signed-in visitors: never stored at the edge (src/server/private-pages.ts).
  if (html && isPerPerson(pathname, request.headers.get('cookie'))) {
    secured.headers.delete('cloudflare-cdn-cache-control')
    secured.headers.delete('cache-tag')
    for (const [name, value] of Object.entries(PRIVATE_HEADERS)) secured.headers.set(name, value)
    return secured
  }
  // A server error is never stored, whatever the page asked for: one failed render must not be shown
  // to every visitor for minutes.
  if (html && secured.status >= 500) {
    secured.headers.delete('cloudflare-cdn-cache-control')
    secured.headers.delete('cache-tag')
    for (const [name, value] of Object.entries(pageCacheHeaders(pathname, secured.status))) secured.headers.set(name, value)
    return secured
  }
  if (html && !secured.headers.has('cloudflare-cdn-cache-control')) {
    const own = secured.headers.get('cache-control')
    if (!own || !/no-store|private/.test(own)) {
      for (const [name, value] of Object.entries(pageCacheHeaders(pathname, secured.status))) secured.headers.set(name, value)
    }
  }
  return secured
}
