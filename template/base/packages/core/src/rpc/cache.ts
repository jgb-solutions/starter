/**
 * Read procedures that clients call with GET, so a CDN can serve repeat calls without running the
 * server (CDNs cache only GET and HEAD, keyed by path and query string, not by user or headers).
 * Seconds the CDN keeps a successful answer. Leave out any procedure that writes, or that answers
 * differently per caller (signed-in user, country, crawler): it stays POST and is never cached.
 * cache.test.ts makes every procedure either join this list or the test's POST_ONLY list.
 * No Zod: clients use this.
 */
export const RPC_EDGE_SECONDS: Readonly<Record<string, number>> = {
  // A short time: items change when someone adds one (data that only changes in a daily job can stay an hour or more).
  'items.list': 60,
}

/** How long the CDN keeps the procedure's answer, or null when it isn't a cacheable read. */
export function rpcEdgeSeconds(path: readonly string[]): number | null {
  return RPC_EDGE_SECONDS[path.join('.')] ?? null
}

/**
 * The cache headers for a cacheable read's answer, or null. `CDN-Cache-Control` is the standard
 * CDN-only header (Cloudflare's edge cache and a self-hosted edge cache both read it); browsers re-check every time,
 * so a deploy or an edit shows once the CDN's copy expires.
 */
export function rpcCacheHeaders(path: readonly string[]): Record<string, string> | null {
  const seconds = rpcEdgeSeconds(path)
  if (seconds === null) return null
  return {
    'cache-control': 'public, max-age=0, must-revalidate',
    'cdn-cache-control': `max-age=${seconds}, stale-while-revalidate=${seconds}`,
  }
}
