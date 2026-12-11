/**
 * How long Cloudflare's edge keeps each page ("cache should be long for
 * rarely changing content"; "we should not clear cache for pages that don't change"). Browsers
 * always revalidate HTML (`max-age=0, must-revalidate`); the edge keeps it for `edge` seconds
 * (`Cloudflare-CDN-Cache-Control`) and serves the stale copy for `stale` more while it refreshes.
 *
 * Every page gets Cache-Tags: `html`, `route:<route id>` and, when given, `kind:<kind>` and
 * `entity:<kind>:<id>`. A deploy purges only `route:<id>` for routes whose page code changed
 * (src/platform/deploy-purge.ts); a write purges `entity:<kind>:<id>`; a change to what every page
 * says (RENDER_VERSION) purges `html`.
 *
 * The edge only stores HTML once the zone has a Cache Rule "eligible for cache" for the site's
 * pages that respects origin headers (apps/web/README.md, "Edge cache").
 */
import { DEFAULT_LOCALE, LOCALES } from '@__APP_SLUG__/core/locales'

const HOUR = 60 * 60
const DAY = 24 * HOUR

/**
 * Bump when a deploy changes what pages say without changing their code (a server-only change to a
 * loader, a service, a shared text). The next start then purges every page (`html`).
 */
export const RENDER_VERSION = 1

/** The optional language prefix of a page's address: English has none, the others /fr, /es, /ht. */
const LANG = `(?:/(?:${LOCALES.filter((locale) => locale !== DEFAULT_LOCALE).join('|')}))?`

export interface PagePolicy {
  /** The route id, as in createFileRoute('/…'). */
  route: string
  /** Matches the request path. */
  path: RegExp
  /** Seconds the edge keeps the page. */
  edge: number
  /** Seconds the edge may serve it stale while it refreshes in the background. */
  stale: number
  kind?: string
  /** The entity id from the path (detail pages), for `entity:<kind>:<id>`. */
  entity?: (match: RegExpMatchArray) => string
}

/**
 * One line per route that renders HTML. Detail pages (`/things/$id`) get long times and an entity
 * tag; lists that change often get short ones. src/server/cache-policy.test.ts fails when a route
 * file has no line here. The longest `edge + stale` must stay under the old-assets archive's
 * KEEP_MS (src/platform/assets.ts, 15 days).
 */
export const PAGE_POLICIES: readonly PagePolicy[] = [
  { route: '/{-$locale}', path: new RegExp(`^${LANG}/?$`), edge: HOUR, stale: DAY },
  { route: '/{-$locale}/privacy', path: new RegExp(`^${LANG}/privacy/?$`), edge: 7 * DAY, stale: 7 * DAY, kind: 'legal' },
]

/** 2xx HTML that matches no line (a route added without one): short, and still tagged. */
const FALLBACK = { edge: 5 * 60, stale: HOUR }

/** 404s, redirects and other non-2xx, non-5xx pages: a minute at the edge, never served stale. */
export const NOT_FOUND = { edge: 60, stale: 0 }

/** Server errors: never stored anywhere, so one failed render is never shown to other visitors. */
export const ERROR_HEADERS = { 'cache-control': 'no-store' } as const

export function pageCacheHeaders(pathname: string, status = 200): Record<string, string> {
  if (status >= 500) return { ...ERROR_HEADERS }
  if (status < 200 || status > 299) return headersFor(NOT_FOUND.edge, NOT_FOUND.stale, ['html', 'status:error'])
  for (const policy of PAGE_POLICIES) {
    const match = pathname.match(policy.path)
    if (!match) continue
    const tags = ['html', `route:${policy.route}`]
    if (policy.kind) tags.push(`kind:${policy.kind}`)
    if (policy.kind && policy.entity) tags.push(`entity:${policy.kind}:${policy.entity(match)}`)
    return headersFor(policy.edge, policy.stale, tags)
  }
  return headersFor(FALLBACK.edge, FALLBACK.stale, ['html', 'route:unknown'])
}

function headersFor(edge: number, stale: number, tags: string[]): Record<string, string> {
  return {
    'cache-control': 'public, max-age=0, must-revalidate',
    'cloudflare-cdn-cache-control': stale ? `public, max-age=${edge}, stale-while-revalidate=${stale}` : `public, max-age=${edge}`,
    'cache-tag': tags.join(','),
  }
}

/** Non-hashed public files (favicon, icons, manifest, share images, robots.txt): revalidated by browsers, kept long at the edge and purged by URL on change. */
export const PUBLIC_FILE_HEADERS = {
  'cache-control': 'public, max-age=0, must-revalidate',
  'cloudflare-cdn-cache-control': `public, max-age=${30 * DAY}`,
} as const

export const LONGEST_PAGE_CACHE_SECONDS = Math.max(...PAGE_POLICIES.map((p) => p.edge + p.stale), FALLBACK.edge + FALLBACK.stale)
