import { createHash } from 'node:crypto'
import { copyFile, mkdir, readdir, rename, stat, unlink, utimes } from 'node:fs/promises'
import { join } from 'node:path'

/**
 * Old builds' page code, kept across deploys (a tab opened before a deploy, or
 * HTML still held at the edge, asks for the previous build's file names; without them the entry
 * script 404s and the page stops being an app). At start, the server copies the current build's
 * /assets files into ASSETS_ARCHIVE_DIR on the data volume, and src/server.ts serves any /assets
 * file the build lacks from there. A file leaves the archive KEEP_MS after the last build that
 * shipped it: longer than the longest edge TTL plus its stale window (src/server/cache-policy.ts),
 * so no cached page can point at a file that's gone.
 */
export const KEEP_MS = 15 * 24 * 60 * 60 * 1000
/** Vite's asset names: flat, no folders, so a request can never leave the folder. */
const ASSET_NAME = /^[\w.-]+$/

const TYPES: Record<string, string> = {
  js: 'text/javascript; charset=utf-8',
  mjs: 'text/javascript; charset=utf-8',
  css: 'text/css; charset=utf-8',
  json: 'application/json',
  map: 'application/json',
  svg: 'image/svg+xml',
  png: 'image/png',
  jpg: 'image/jpeg',
  webp: 'image/webp',
  avif: 'image/avif',
  ico: 'image/x-icon',
  woff2: 'font/woff2',
  woff: 'font/woff',
  wasm: 'application/wasm',
}

async function namesIn(dir: string): Promise<string[]> {
  try {
    const entries = await readdir(dir, { withFileTypes: true })
    return entries.filter((entry) => entry.isFile() && ASSET_NAME.test(entry.name)).map((entry) => entry.name)
  } catch {
    return []
  }
}

/** The build's id: a hash of its asset file names (Vite puts a content hash in each). */
export function buildIdOf(names: string[]): string {
  return createHash('sha256')
    .update([...names].sort().join('\n'))
    .digest('hex')
    .slice(0, 16)
}

/**
 * Copies the current build's files into the archive (marking them as shipped now) and removes the
 * files no build has shipped for KEEP_MS. Safe to run again: copies are skipped when present.
 */
export async function archiveAssets(buildDir: string, archiveDir: string, now = Date.now()) {
  const current = await namesIn(buildDir)
  await mkdir(archiveDir, { recursive: true })
  const shipped = new Date(now)
  let copied = 0
  for (const name of current) {
    const target = join(archiveDir, name)
    const exists = await stat(target).then(
      () => true,
      () => false,
    )
    if (!exists) {
      // Copy then rename, so a request never reads a half-written file.
      const partial = `${target}.partial`
      await copyFile(join(buildDir, name), partial)
      await rename(partial, target)
      copied++
    }
    await utimes(target, shipped, shipped)
  }
  const keep = new Set(current)
  let pruned = 0
  for (const name of await namesIn(archiveDir)) {
    if (keep.has(name)) continue
    const path = join(archiveDir, name)
    const info = await stat(path).catch(() => null)
    if (info && now - info.mtimeMs > KEEP_MS) {
      await unlink(path).catch(() => undefined)
      pruned++
    }
  }
  return { buildId: buildIdOf(current), copied, pruned }
}

/** The build's precompressed copies (compressPublicAssets in vite.config.ts), best first. */
const ENCODINGS = [
  { name: 'br', ext: '.br' },
  { name: 'gzip', ext: '.gz' },
] as const

/**
 * An /assets file from the archive, immutable like the build's own; null when it isn't there. Sends
 * the archived .br or .gz copy when the browser accepts it, as the build's own files are.
 */
export async function archivedAsset(archiveDir: string, pathname: string, acceptEncoding = ''): Promise<Response | null> {
  const name = pathname.slice('/assets/'.length)
  // A name starting with a dot (`..`, hidden files) is never a build file: Bun.file would open the folder above.
  if (!pathname.startsWith('/assets/') || !ASSET_NAME.test(name) || name.startsWith('.') || name.endsWith('.partial')) return null
  const ext = name.slice(name.lastIndexOf('.') + 1)
  if (ext === 'br' || ext === 'gz') return null
  const accepted = acceptEncoding.toLowerCase()
  const headers: Record<string, string> = {
    'content-type': TYPES[ext] ?? 'application/octet-stream',
    'cache-control': 'public, max-age=31536000, immutable',
    vary: 'accept-encoding',
  }
  // Bun.file bodies: Bun sends the file straight from disk (sendfile), without reading it into memory first.
  for (const encoding of ENCODINGS) {
    if (!new RegExp(`\\b${encoding.name}\\b`).test(accepted)) continue
    const compressed = Bun.file(join(archiveDir, name + encoding.ext))
    if (await compressed.exists()) return new Response(compressed, { headers: { ...headers, 'content-encoding': encoding.name } })
  }
  const body = Bun.file(join(archiveDir, name))
  if (!(await body.exists())) return null
  return new Response(body, { headers })
}
