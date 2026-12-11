import { WORKER_RPC_PATH } from '@__APP_SLUG__/core/worker/contract'
import { RPCHandler } from '@orpc/server/fetch'
import { kv } from './kv'
import { os, type WorkerEnv } from './os'
import type { Fetcher } from './source'

export type { WorkerEnv } from './os'

/**
 * __APP_SLUG__-worker: this Bun app's proxy to Cloudflare (apps/worker/README.md). The app's server
 * reaches Cloudflare's services through the Worker's bindings (KV here; R2, Queues, AI Gateway… when
 * the app needs them), and every call to an outside source leaves from Cloudflare's addresses, never
 * from our server's IP.
 *
 * It serves the oRPC contract in packages/core/src/worker/contract.ts at /rpc:
 * - only with `Authorization: Bearer <WORKER_SECRET>`, compared in constant time, before any
 *   procedure runs (anything else: 403, or 404 off /rpc);
 * - one folder per Cloudflare service (./kv), each procedure using its binding;
 * - one procedure per source call, each building its source's URL itself and fetching it through
 *   `fromSource` (./source.ts), so the Worker can't be pointed anywhere else.
 * No pass-through and no host allowlist: a source the contract doesn't name can't be reached.
 */

/**
 * One handler per procedure. A source call looks like:
 *   chart: os.deezer.chart.handler(({ input, context, errors }) =>
 *     fromSource(context.fetcher, errors, { url: deezerChartUrl(input) }, workerOutputs['deezer.chart'])),
 */
export const router = os.router({
  ping: os.ping.handler(() => ({ ok: true as const })),
  kv,
})

const rpc = new RPCHandler(router)

/** Constant-time comparison of two strings, through their SHA-256 digests (always 32 bytes). */
async function sameSecret(given: string, expected: string): Promise<boolean> {
  const encoder = new TextEncoder()
  const [a, b] = await Promise.all([
    crypto.subtle.digest('SHA-256', encoder.encode(given)),
    crypto.subtle.digest('SHA-256', encoder.encode(expected)),
  ])
  const x = new Uint8Array(a)
  const y = new Uint8Array(b)
  let diff = 0
  for (let i = 0; i < x.length; i++) diff |= (x[i] ?? 0) ^ (y[i] ?? 0)
  return diff === 0
}

const plain = (status: number, text: string) =>
  new Response(text, { status, headers: { 'content-type': 'text/plain', 'cache-control': 'no-store' } })

/** The whole Worker; `fetcher` is replaced in tests. */
export async function route(request: Request, env: WorkerEnv, fetcher: Fetcher = (url, init) => fetch(url, init)): Promise<Response> {
  const { pathname } = new URL(request.url)
  if (!pathname.startsWith(`${WORKER_RPC_PATH}/`)) return plain(404, 'Not found')
  const secret = env.WORKER_SECRET
  const bearer = /^Bearer (.+)$/.exec(request.headers.get('authorization') ?? '')?.[1] ?? ''
  if (!secret || !(await sameSecret(bearer, secret))) return plain(403, 'Forbidden')
  const { matched, response } = await rpc.handle(request, { prefix: WORKER_RPC_PATH, context: { fetcher, env } })
  if (!matched) return plain(404, 'Not found')
  // Answers are for one caller: never kept by a cache along the way.
  const headers = new Headers(response.headers)
  headers.set('cache-control', 'no-store')
  return new Response(response.body, { status: response.status, headers })
}

export default {
  fetch: (request: Request, env: WorkerEnv) => route(request, env),
}
