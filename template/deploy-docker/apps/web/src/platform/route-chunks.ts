import { createHash } from 'node:crypto'

/**
 * Which page code each route ships, so a deploy can purge only the routes whose code changed (
 * rule, 2026-11-14). Built from the client bundle by the `routeChunks` plugin in vite.config.ts and
 * written to ROUTE_CHUNKS_FILE. A route's hash covers its own chunks and everything they import,
 * except what the entry already loads on every page (the runtime, React, the router, the root
 * layout): those change on most deploys, and an old page that names them still works because the
 * old-assets archive keeps their files (src/platform/assets.ts).
 */
export interface BundleChunk {
  fileName: string
  isEntry: boolean
  imports: readonly string[]
  dynamicImports?: readonly string[]
  /** The module the chunk was built for, e.g. /app/src/routes/privacy.tsx?tsr-split=component. */
  facadeModuleId: string | null
  moduleIds?: readonly string[]
}

/**
 * src/routes/things/$id.tsx → /things/$id; index and `route` files → their folder (a folder's `route.tsx` is its
 * layout, so its chunks count for the folder's id too); pathless `_layout` folders drop out. The optional
 * language folder keeps its name: src/routes/{-$locale}/privacy.tsx → /{-$locale}/privacy.
 */
export function routeIdOf(file: string): string | null {
  const match = file.match(/\/src\/routes\/(.+?)\.(tsx|ts)(\?.*)?$/)
  if (!match) return null
  if (match[1] === '__root') return null
  // Flat route files use dots for folders (things.$id.tsx); `[.]` is a literal dot (sitemap[.]xml.ts).
  const segments = match[1]
    .replaceAll('[.]', '\u0000')
    .split(/[/.]/)
    .map((segment) => segment.replaceAll('\u0000', '.'))
    .filter((segment) => segment !== 'index' && segment !== 'route' && !segment.startsWith('_') && !segment.startsWith('('))
  return `/${segments.join('/')}`
}

/** Route id → hash of the chunk names (each holding a content hash) only that route needs. */
export function routeChunkHashes(chunks: readonly BundleChunk[]): Record<string, string> {
  const byName = new Map(chunks.map((chunk) => [chunk.fileName, chunk]))
  const closure = (start: string, into = new Set<string>()) => {
    if (into.has(start)) return into
    into.add(start)
    for (const name of byName.get(start)?.imports ?? []) closure(name, into)
    return into
  }
  const shared = new Set<string>()
  for (const chunk of chunks) if (chunk.isEntry) closure(chunk.fileName, shared)

  const perRoute = new Map<string, Set<string>>()
  for (const chunk of chunks) {
    const route = chunk.facadeModuleId ? routeIdOf(chunk.facadeModuleId) : null
    if (!route) continue
    const names = perRoute.get(route) ?? new Set<string>()
    for (const name of closure(chunk.fileName)) if (!shared.has(name)) names.add(name)
    perRoute.set(route, names)
  }
  const hashes: Record<string, string> = {}
  for (const [route, names] of [...perRoute].sort(([a], [b]) => a.localeCompare(b))) {
    hashes[route] = createHash('sha256')
      .update([...names].sort().join('\n'))
      .digest('hex')
      .slice(0, 16)
  }
  return hashes
}

/** Routes added, removed or changed between two builds' maps. */
export function changedRoutes(previous: Record<string, string>, next: Record<string, string>): string[] {
  const routes = new Set([...Object.keys(previous), ...Object.keys(next)])
  return [...routes].filter((route) => previous[route] !== next[route]).sort()
}
