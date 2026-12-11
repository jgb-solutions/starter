import { createORPCClient } from '@orpc/client'
import { RPCLink } from '@orpc/client/fetch'
import type { RouterContractClient } from '@orpc/contract'
import { rpcEdgeSeconds } from './cache'
import type { contract } from './contract'

// Error helpers for callers, so apps depend on this package only (not on @orpc/client directly).
export { isDefinedError, ORPCError, safe } from '@orpc/client'

/** Where the website serves the RPC router (apps/web/src/routes/api/rpc.$.ts). */
export const RPC_PATH = '/api/rpc'

export type RpcClient = RouterContractClient<typeof contract>

type Options = {
  /** The website's origin, e.g. https://example.com or http://192.168.1.20:3000 in development. */
  origin: string
  /** Extra headers on every call, e.g. an auth token later. */
  headers?: () => Record<string, string> | Promise<Record<string, string>>
}

/**
 * The typed RPC client: `rpc.<feature>.<procedure>()` is checked against the contract at compile time and the
 * server validates every input at runtime. The mobile app and the E2E tests use it. Cacheable reads
 * go as GET so a CDN can cache them (./cache.ts, RPCLink's documented `method` option); the rest as POST.
 */
export function createRpcClient({ origin, headers }: Options): RpcClient {
  const link = new RPCLink({
    origin,
    url: RPC_PATH,
    headers: headers ?? (() => ({})),
    method: (_options, path) => (rpcEdgeSeconds(path) === null ? 'POST' : 'GET'),
  })
  return createORPCClient(link)
}
