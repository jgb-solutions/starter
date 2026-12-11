import { createWorkerClient, type WorkerClient } from '@__APP_SLUG__/core/worker/client'
import { createServerOnlyFn } from '@tanstack/react-start'
import * as z from 'zod'

/**
 * The Worker's typed client (apps/worker/README.md), for server functions, jobs and
 * scripts: every call to a third-party source goes through it, so it leaves from Cloudflare's
 * addresses and never from our server's IP. It carries the secret key, so it never reaches the
 * browser (createServerOnlyFn fails loudly if page code ever calls it).
 *
 *   const chart = await workerClient().deezer.chart({ country: 'US' })
 */

const WorkerSettings = z.object({
  WORKER_URL: z.url({ protocol: /^https?$/ }),
  WORKER_SECRET: z.string().min(32, 'WORKER_SECRET must be at least 32 characters'),
})

/** The client from the environment's settings, or a clear error naming what's missing. */
export function workerFromEnv(env: Record<string, string | undefined>): WorkerClient {
  const parsed = WorkerSettings.safeParse(env)
  if (!parsed.success)
    throw new Error(
      `The Worker isn't set up: ${parsed.error.issues.map((issue) => issue.path.join('.') || issue.message).join(', ')} (apps/worker/README.md).`,
    )
  return createWorkerClient({ url: parsed.data.WORKER_URL, secret: parsed.data.WORKER_SECRET })
}

let client: WorkerClient | undefined

/**
 * One client per process, built on first use (so a server without the settings still starts).
 * @public Called by the app's server functions and jobs as they add sources.
 */
export const workerClient = createServerOnlyFn((): WorkerClient => (client ??= workerFromEnv(process.env)))
