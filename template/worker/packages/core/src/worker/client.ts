import { createORPCClient } from '@orpc/client'
import { RPCLink } from '@orpc/client/fetch'
import type { RouterContractClient } from '@orpc/contract'
import { WORKER_RPC_PATH, type workerContract } from './contract'

export type WorkerClient = RouterContractClient<typeof workerContract>

type Options = {
  /** The Worker's address, e.g. https://<app>-worker.<account>.workers.dev (WORKER_URL). */
  url: string
  /** The shared key (WORKER_SECRET). It travels only in the Authorization header, never in a URL. */
  secret: string
  /** Replaced in tests (a stand-in Worker); the platform's fetch otherwise. */
  fetch?: (request: Request) => Promise<Response>
}

/**
 * The typed client for the Worker: `worker.<source>.<call>(input)` is checked against the
 * contract at compile time, and the Worker validates every input and answer at runtime. Server-side
 * callers only (it carries the secret): apps/web/src/server/worker.ts builds it from the environment.
 * Every call is a POST, so no cache or log along the way keeps an input.
 */
export function createWorkerClient({ url, secret, fetch: fetcher }: Options): WorkerClient {
  const link = new RPCLink({
    origin: url.replace(/\/+$/, ''),
    url: WORKER_RPC_PATH,
    headers: () => ({ authorization: `Bearer ${secret}` }),
    ...(fetcher ? { fetch: (target: string, init: RequestInit) => fetcher(new Request(target, init)) } : {}),
  })
  return createORPCClient(link)
}
