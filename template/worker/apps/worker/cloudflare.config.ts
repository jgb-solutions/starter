import { defineConfig } from 'cf/config'

/**
 * __APP_SLUG__-worker (src/index.ts; README.md): this Bun app's proxy to Cloudflare. Its services
 * through the bindings below, and every call from our server to a third-party source, from
 * Cloudflare's addresses. No routes and no custom domain: it answers on its workers.dev address only,
 * so a zone's rate limits never apply to it. One secret, WORKER_SECRET, which the app's server sends
 * with WORKER_URL (README.md shows how to set both from the terminal). Deployed by CI on main
 * (.github/workflows/ci.yml), with cf on Node 26 (.nvmrc; docs/CF-MIGRATION.md).
 */
export default defineConfig({
  worker: {
    name: '__APP_SLUG__-worker',
    entrypoint: './src/index.ts',
    compatibilityDate: '__TODAY__',
    workersDev: true,
    previewUrls: false,
    observability: { enabled: true, headSamplingRate: 0.05 },
    env: {
      // A source's own limit, when it has one (README.md, "Adding a source"); the binding's name goes
      // in WorkerEnv and the procedure passes it to fromSource. Periods are 10 or 60 seconds, e.g.
      // EXAMPLE_LIMIT: bindings.rateLimit({ namespace: '1001', simple: { limit: 20, period: 10 } }),
      //
      // Each Cloudflare service gets its binding when the app first uses it, never before. The kv
      // procedures (src/kv) answer NOT_SET_UP until this is uncommented with the namespace's id
      // (create it in the dashboard, or `bunx cf kv namespaces create`), with `bindings` imported:
      // KV: bindings.kv({ id: '<namespace id>' }),
    },
  },
})
