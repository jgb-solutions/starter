import * as z from 'zod'
import { base } from './base'
import { kvContract } from './kv/contract'

/**
 * The Worker's contract (apps/worker; added by the starter's add-worker.ts): this Bun app's proxy to
 * Cloudflare. Two kinds of procedures, both behind the same Bearer key:
 * - **Cloudflare's services**, reached through the Worker's bindings (KV, R2, Queues, AI Gateway,
 *   cache purges…): one folder per service, `<service>/contract.ts` here and
 *   `apps/worker/src/<service>/index.ts` there. KV is the example.
 * - **Outside data:** every call the server makes to a third-party source goes out through the
 *   Worker, from Cloudflare's addresses, never from our server's IP. One procedure per source call;
 *   the Worker builds the URL itself and checks the answer's shape (apps/worker/README.md).
 *
 * Only server-side code calls it (server functions, jobs, scripts), through the typed client in
 * ./client.ts with the secret key. Never the browser or the mobile app.
 */
export const workerContract = {
  /** Answers without calling anything: the app's health check and the deploy's smoke test. */
  ping: base.output(z.object({ ok: z.literal(true) })),
  kv: kvContract,
}

export type WorkerContract = typeof workerContract

/** Where the Worker serves the contract. */
export const WORKER_RPC_PATH = '/rpc'
