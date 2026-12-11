import { bindings, defineConfig } from 'cf/config'

/**
 * The D1 database's id, from `bunx cf d1 create __APP_SLUG__` (or the dashboard), before the first
 * deploy. Local development doesn't need a real one. `bun run db:migrate` reads it from here.
 */
export const D1_ID = '00000000-0000-4000-8000-000000000000'

/**
 * The Worker, typed (cf 1.0; it replaced wrangler.jsonc on 2026-12-09). `cf dev`, `cf build` and
 * `cf deploy` read this file, and so does the Vite plugin. After changing it, `bun run cf-typegen`
 * refreshes the binding types in .cloudflare/types (typecheck does it too).
 *
 * E2E builds (E2E=1, playwright.config.ts) are a separate Worker with no routes, no workers.dev
 * address, no preview URLs and no cron jobs, so a test build can never replace the real one. Put
 * test-only vars (fixture-server URLs, stand-in keys) in the E2E branch too.
 */
export default defineConfig(() => {
  const e2e = Boolean(process.env.E2E)
  return {
    worker: {
      name: e2e ? '__APP_SLUG__-e2e-build' : '__APP_SLUG__',
      compatibilityDate: '2026-12-01',
      compatibilityFlags: ['nodejs_compat'],
      // Our server entry: security headers and Sentry around the TanStack Start handler.
      entrypoint: './src/server.ts',
      observability: { enabled: true, traces: { enabled: true } },
      ...(e2e ? { workersDev: false, previewUrls: false } : {}),
      env: {
        // This version's id, for /api/health's detail (src/server/health/platform.ts).
        CF_VERSION_METADATA: bindings.versionMetadata(),
        DB: bindings.d1({ name: '__APP_SLUG__', id: D1_ID }),
      },
    },
  }
})
