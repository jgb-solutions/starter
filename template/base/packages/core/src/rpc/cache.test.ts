import { describe, expect, it } from 'bun:test'
import { RPC_EDGE_SECONDS, rpcCacheHeaders, rpcEdgeSeconds } from './cache'
import { contract } from './contract'

/** Every procedure's path in the contract ("items.list"). */
function procedurePaths(router: object, prefix: string[] = []): string[] {
  return Object.entries(router).flatMap(([key, value]: [string, unknown]) => {
    if (typeof value !== 'object' || value === null) return []
    return '~orpc' in value ? [[...prefix, key].join('.')] : procedurePaths(value, [...prefix, key])
  })
}

/** Procedures that write, or answer differently per caller: always POST, never cached. */
const POST_ONLY = ['items.add']

describe('RPC cache list', () => {
  it('lists only procedures that exist', () => {
    const paths = new Set(procedurePaths(contract))
    expect([...Object.keys(RPC_EDGE_SECONDS), ...POST_ONLY].filter((path) => !paths.has(path))).toEqual([])
  })

  it('makes every procedure choose: cached read or POST only', () => {
    const undecided = procedurePaths(contract).filter((path) => !(path in RPC_EDGE_SECONDS) && !POST_ONLY.includes(path))
    expect(undecided).toEqual([])
  })

  it('gives cache headers to cacheable reads only', () => {
    expect(rpcEdgeSeconds(['items', 'list'])).toBe(60)
    expect(rpcCacheHeaders(['items', 'list'])).toEqual({
      'cache-control': 'public, max-age=0, must-revalidate',
      'cdn-cache-control': 'max-age=60, stale-while-revalidate=60',
    })
    expect(rpcCacheHeaders(['items', 'add'])).toBeNull()
  })
})
