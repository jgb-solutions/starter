import { workerContract } from '@__APP_SLUG__/core/worker/contract'
import { implement } from '@orpc/server'
import type { Fetcher } from './source'

/** The part of a KV binding the kv procedures use (Cloudflare's KVNamespace has it). */
export type KvStore = {
  get(key: string): Promise<string | null>
  put(key: string, value: string, options?: { expirationTtl?: number }): Promise<void>
}

/**
 * The Worker's settings and bindings: one secret (WORKER_SECRET: README.md, step 1), plus each
 * binding and source key when the app uses it. A binding is optional here until cloudflare.config.ts has it;
 * its procedures answer NOT_SET_UP meanwhile.
 */
export type WorkerEnv = { WORKER_SECRET?: string; KV?: KvStore }

export type Context = { fetcher: Fetcher; env: WorkerEnv }

/** The contract's implementer: every service's handlers start from it. */
export const os = implement(workerContract).$context<Context>()
