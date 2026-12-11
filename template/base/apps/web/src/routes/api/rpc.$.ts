import { onError, ORPCError } from '@orpc/server'
import { RPCHandler } from '@orpc/server/fetch'
import { ResponseHeadersHandlerPlugin } from '@orpc/server/plugins'
import { RPC_DEFAULT_ALLOW_METHODS } from '@orpc/server/standard'
import { createFileRoute } from '@tanstack/react-router'
import { rpcEdgeSeconds } from '@__APP_SLUG__/core/rpc/cache'
import { RPC_PATH } from '@__APP_SLUG__/core/rpc/client'
import { router } from '@/server/rpc/router'

/** Errors that are part of normal use (bad input, missing data…), not worth logging. */
const EXPECTED = new Set(['BAD_REQUEST', 'UNAUTHORIZED', 'FORBIDDEN', 'NOT_FOUND', 'TOO_MANY_REQUESTS'])

const handler = new RPCHandler(router, {
  // GET only for the cacheable reads (packages/core/src/rpc/cache.ts): they change nothing, so a GET
  // link can't act for anyone, even once sign-in cookies exist.
  allowMethods: (method, _procedure, path) =>
    method === 'GET' ? rpcEdgeSeconds(path) !== null : RPC_DEFAULT_ALLOW_METHODS.includes(method),
  // Lets procedures set response headers: the CDN cache ones (src/server/rpc/router.ts).
  plugins: [new ResponseHeadersHandlerPlugin()],
  interceptors: [
    onError((error) => {
      if (!(error instanceof ORPCError && EXPECTED.has(error.code))) console.error(error)
    }),
  ],
})

/** Serves the RPC router at /api/rpc/*: cacheable reads as GET, the rest as POST. */
export const Route = createFileRoute('/api/rpc/$')({
  server: {
    handlers: {
      ANY: async ({ request }) => {
        const { matched, response } = await handler.handle(request, { prefix: RPC_PATH, context: {} })
        if (!matched) return new Response('Not found', { status: 404, headers: { 'cache-control': 'no-store' } })
        if (response.ok) return response
        // Errors (unknown id, bad input, limits) are never kept: CDNs cache a GET's 404 for a few
        // minutes when it has no cache header, hiding a record added meanwhile.
        const uncached = new Response(response.body, response)
        uncached.headers.set('cache-control', 'no-store')
        return uncached
      },
    },
  },
})
