import { createHash } from 'node:crypto'
import { readdir, readFile, writeFile } from 'node:fs/promises'
import { join, relative } from 'node:path'
import { absoluteUrl } from '@__APP_SLUG__/core/site'
import { RENDER_VERSION } from '../server/cache-policy'
import { purge, type Send } from './edge-purge'
import { changedRoutes } from './route-chunks'

/**
 * After a deploy, clear only what changed at Cloudflare's edge:
 * - pages of routes whose code changed (Cache-Tag `route:<id>`, from ROUTE_CHUNKS_FILE);
 * - every page when RENDER_VERSION changed (`html`);
 * - non-hashed public files whose bytes changed (favicon, icons, manifest, share images…), by URL.
 * Hashed /assets files never need it: a new build has new names. What was purged last is kept in
 * DEPLOY_STATE_FILE on the data volume. The first start with no state purges nothing (it records).
 */
export interface DeployState {
  renderVersion: number
  routes: Record<string, string>
  publicFiles: Record<string, string>
}

async function filesUnder(dir: string, skip: string): Promise<string[]> {
  const out: string[] = []
  const walk = async (current: string) => {
    for (const entry of await readdir(current, { withFileTypes: true }).catch(() => [])) {
      const path = join(current, entry.name)
      if (entry.isDirectory()) {
        if (path !== skip) await walk(path)
      } else out.push(path)
    }
  }
  await walk(dir)
  return out
}

/** URL path → content hash of each public file outside /assets. */
export async function publicFileHashes(publicDir: string): Promise<Record<string, string>> {
  const hashes: Record<string, string> = {}
  for (const file of (await filesUnder(publicDir, join(publicDir, 'assets'))).sort()) {
    hashes[`/${relative(publicDir, file).split('\\').join('/')}`] = createHash('sha256')
      .update(await readFile(file))
      .digest('hex')
      .slice(0, 16)
  }
  return hashes
}

export function plan(previous: DeployState | null, next: DeployState) {
  if (!previous) return { tags: [] as string[], files: [] as string[] }
  const tags =
    previous.renderVersion !== next.renderVersion ? ['html'] : changedRoutes(previous.routes, next.routes).map((route) => `route:${route}`)
  const files = Object.keys({ ...previous.publicFiles, ...next.publicFiles })
    .filter((path) => previous.publicFiles[path] !== next.publicFiles[path])
    .sort()
  return { tags, files }
}

export interface DeployPurgeOptions {
  publicDir: string
  routeChunksFile: string
  stateFile: string
  zoneId: string
  token: string
  send?: Send
}

export async function purgeChangedAfterDeploy(options: DeployPurgeOptions) {
  const previous = await readFile(options.stateFile, 'utf8')
    .then((text) => JSON.parse(text) as DeployState)
    .catch(() => null)
  const routes = await readFile(options.routeChunksFile, 'utf8')
    .then((text) => JSON.parse(text) as Record<string, string>)
    .catch(() => ({}))
  const next: DeployState = { renderVersion: RENDER_VERSION, routes, publicFiles: await publicFileHashes(options.publicDir) }
  const { tags, files } = plan(previous, next)
  let ok = true
  if (tags.length) ok = (await purge(options.zoneId, options.token, { tags }, options.send)).ok && ok
  if (files.length)
    ok = (await purge(options.zoneId, options.token, { files: files.map((path) => absoluteUrl(path)) }, options.send)).ok && ok
  // Recorded only when the purge worked, so a failed one is tried again at the next start.
  if (ok) await writeFile(options.stateFile, JSON.stringify(next))
  return { tags, files, ok }
}
