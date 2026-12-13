import { expect, test } from 'bun:test'
import { Glob } from 'bun'
import { KEEP_MS } from '../platform/assets'
import { routeIdOf } from '../platform/route-chunks'
import { LONGEST_PAGE_CACHE_SECONDS, NOT_FOUND, PAGE_POLICIES, pageCacheHeaders } from './cache-policy'
import { NEVER_CACHED } from './private-pages'

test('every page route has a cache line', () => {
  const routes = [...new Glob('**/*.{ts,tsx}').scanSync('src/routes')]
    // API and non-HTML routes (the RPC handler, the sitemap, the share cards) set their own caching.
    .filter((file) => !file.startsWith('api/') && !file.startsWith('og/') && !file.includes('[.]') && !file.startsWith('__root'))
    .map((file) => routeIdOf(`/x/src/routes/${file}`))
    // Per-person pages are never cached (src/server/private-pages.ts), checked on their address:
    // '/{-$locale}/sign-in' is /sign-in (and /fr/sign-in…).
    .filter((route) => route && !NEVER_CACHED.test(route.replace(/^\/\{-\$locale\}(?=\/)/, '')))
  const covered = new Set(PAGE_POLICIES.map((policy) => policy.route))
  expect(routes.filter((route) => route && !covered.has(route))).toEqual([])
})

test('pages: browsers revalidate, the edge keeps them, and they carry their tags', () => {
  const headers = pageCacheHeaders('/privacy')
  expect(headers['cache-control']).toBe('public, max-age=0, must-revalidate')
  expect(headers['cloudflare-cdn-cache-control']).toMatch(/max-age=\d+, stale-while-revalidate=\d+/)
  expect(headers['cache-tag']).toBe('html,route:/{-$locale}/privacy,kind:legal')
  expect(pageCacheHeaders('/fr/privacy')['cache-tag']).toBe('html,route:/{-$locale}/privacy,kind:legal')
  expect(pageCacheHeaders('/es')['cache-tag']).toBe('html,route:/{-$locale}')
  expect(pageCacheHeaders('/')['cache-tag']).toBe('html,route:/{-$locale}')
  expect(pageCacheHeaders('/no-such-page')['cache-tag']).toBe('html,route:unknown')
})

test('a missing page stays a minute at the edge; a server error is never stored', () => {
  for (const status of [301, 404]) {
    const headers = pageCacheHeaders('/privacy', status)
    expect(headers['cloudflare-cdn-cache-control']).toBe(`public, max-age=${NOT_FOUND.edge}`)
    expect(headers['cache-tag']).toBe('html,status:error')
  }
  expect(NOT_FOUND.edge).toBeLessThanOrEqual(60)
  for (const status of [500, 502, 503]) expect(pageCacheHeaders('/', status)).toEqual({ 'cache-control': 'no-store' })
})

test('the old-assets archive outlives every cached page', () => {
  expect(LONGEST_PAGE_CACHE_SECONDS * 1000).toBeLessThan(KEEP_MS)
})
