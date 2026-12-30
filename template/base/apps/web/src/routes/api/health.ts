import { createFileRoute } from '@tanstack/react-router'
import { healthHandler } from '@/server/health'
import { databaseProbes } from '@/server/health/database'
import { healthSettings, platformProbes } from '@/server/health/platform'

/**
 * Uptime checks, the container's HEALTHCHECK and the deploy check: `{ ok, commit }`, `ok` from the
 * database alone (503 without it).
 * With `x-health-token: <HEALTH_TOKEN>`, every dependency, timed, and the release (src/server/health.ts).
 */
let handle: ((request: Request) => Promise<Response>) | undefined

export const Route = createFileRoute('/api/health')({
  server: {
    handlers: {
      GET: ({ request }) => {
        handle ??= healthHandler({
          probes: { ...databaseProbes, ...platformProbes },
          required: Object.keys(databaseProbes),
          ...healthSettings(),
        })
        return handle(request)
      },
    },
  },
})
