import { implement, ORPCError } from '@orpc/server'
import type { ResponseHeadersHandlerPluginContext } from '@orpc/server/plugins'
import { rpcCacheHeaders } from '@__APP_SLUG__/core/rpc/cache'
import { contract } from '@__APP_SLUG__/core/rpc/contract'
import { getDb } from '@/db'
import { ValidationError } from '../errors'
import * as items from '../services/items'

/**
 * The RPC router: implements the shared contract (packages/core/src/rpc/contract.ts) for the
 * mobile app and other typed clients. Handlers only call services, like the server functions do.
 * Inputs are already validated against the contract's schemas when a handler runs.
 */
const os = implement(contract).$context<RpcContext>()

/** What every call carries: response headers (set by the Response Headers plugin in src/routes/api/rpc.$.ts). */
export type RpcContext = ResponseHeadersHandlerPluginContext

/** Turns our ValidationError into a typed BAD_REQUEST the client can read. */
const validationErrors = os.middleware(async ({ next }) => {
  try {
    return await next()
  } catch (error) {
    if (error instanceof ValidationError) throw new ORPCError('BAD_REQUEST', { message: error.message })
    throw error
  }
})

/**
 * CDN cache headers for the cacheable reads (packages/core/src/rpc/cache.ts), through the Response
 * Headers plugin. Only a successful answer gets them, and a handler that chose its own keeps it
 * (`context.resHeaders?.set('cache-control', 'no-store')` for an answer that mustn't be shared).
 * In-process calls (server functions) have no resHeaders and are left alone.
 */
const cdnCache = os.middleware(async ({ context, next, path }) => {
  const result = await next()
  const headers = rpcCacheHeaders(path)
  if (headers && context.resHeaders && !context.resHeaders.has('cache-control')) {
    for (const [name, value] of Object.entries(headers)) context.resHeaders.set(name, value)
  }
  return result
})

const base = os.use(validationErrors).use(cdnCache)

export const router = base.router({
  items: {
    list: base.items.list.handler(async () => items.listItems(await getDb())),
    add: base.items.add.handler(async ({ input }) => items.addItem(await getDb(), input)),
  },
})
