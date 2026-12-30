/**
 * Fails when the JavaScript sent to browsers grows past its budget. It builds the app itself first,
 * with the stand-in build settings below, so a laptop and CI measure the same bundle
 * 2026-11-22): run `bun run check:bundle`, here and in CI, and quote only its numbers. Sizes are
 * gzipped, like what visitors download. Three limits:
 *
 * - shell: the entry file and what it imports, which every page loads (React, the router, the frame);
 * - page: what one visit to one page downloads, the shell plus that page's chunks (and its parents');
 * - total: every JavaScript file in the build, a loose cap on growth.
 *
 * And no visitor's page may get any of /admin's files, at first or after a click (admin-files.ts).
 *
 * Pages come from TanStack Start's build manifest (each route's preloads), so a heavy library that
 * only one page imports shows on that page's line. The limits are the maintainer's (see BUDGET_KB): change
 * them only when the maintainer says so, in the change that explains why (docs/LESSONS.md).
 */
import { spawnSync } from 'node:child_process'
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { gzipSync } from 'node:zlib'
import { ADMIN_MODULE, adminLeaks, type BrowserFiles } from './admin-files'

/**
 * Limit for every public app: 250 KB (gzipped). Shell, each
 * page and the total all stop at 250 KB. For scale: a fresh project measured shell 114.9 KB, home
 * 117.5 KB and 118 KB in all (2026-11-21); the accounts add-on's shell 121.58 KB (2026-11-22).
 */
const BUDGET_KB = { shell: 250, page: 250, total: 250 }

/** Under this much room left on a limit, the check warns (it still passes). */
const WARN_KB = 0.5

/**
 * The build settings production has, as stand-ins: every feature that changes the browser code is
 * on, so its code is measured (a CI build without VITE_SENTRY_DSN never measured
 * the error-reporting chunk). Written here, not in the workflow or the shell, so nothing outside the
 * script can change what's measured. Add any new VITE_* setting the page code reads.
 */
const STAND_IN_ENV = {
  VITE_SENTRY_DSN: 'https://0123456789abcdef0123456789abcdef@errors.example.com/1',
  VITE_CF_ANALYTICS_TOKEN: '0123456789abcdef0123456789abcdef',
}

/** Where the build puts browser files and its server manifest: Cloudflare (`cf build`'s Build Output), Vite, or Bun (Nitro). */
const APP = fileURLToPath(new URL('..', import.meta.url))
const BUILDS = [
  { assets: '.cloudflare/output/v1/workers/default/assets/assets', server: '.cloudflare/output/v1/workers/default/bundle' },
  { assets: 'dist/client/assets', server: 'dist/server' },
  { assets: '.output/public/assets', server: '.output/server' },
].map((build) => ({ assets: join(APP, build.assets), server: join(APP, build.server) }))

// A fresh build with the stand-ins, never a leftover one built with other settings.
for (const dir of ['dist', '.output', '.cloudflare/output']) rmSync(join(APP, dir), { recursive: true, force: true })
console.log('Building with the stand-in settings (VITE_SENTRY_DSN, VITE_CF_ANALYTICS_TOKEN)…')
const madeOf = join(mkdtempSync(join(tmpdir(), 'bundle-')), 'files.json')
// node:child_process, not Bun.spawnSync: on Cloudflare this folder has bun:test's types only.
const built = spawnSync('bun', ['run', 'build'], {
  cwd: APP,
  env: { ...process.env, ...STAND_IN_ENV, BROWSER_FILES: madeOf },
  stdio: ['ignore', 'ignore', 'inherit'],
})
if (built.status !== 0) {
  console.error('✗ The build failed (above).')
  process.exit(1)
}

const build = BUILDS.find((candidate) => existsSync(candidate.assets))
if (!build) {
  console.error('✗ The build wrote no browser files where this script looks (.cloudflare/output, dist/client or .output/public).')
  process.exit(1)
}
const warnings: string[] = []

/** "budget 250 KB, 2.3 KB left", with a warning when less than WARN_KB is left. */
function room(what: string, kb: number, budget: number): string {
  const left = budget - kb
  if (left >= 0 && left < WARN_KB) warnings.push(`${what} is ${left.toFixed(2)} KB under its ${budget} KB budget`)
  return `budget ${budget} KB, ${left >= 0 ? `${left.toFixed(1)} KB left` : `${(-left).toFixed(1)} KB over`}`
}

const kbOf = new Map(
  readdirSync(build.assets)
    .filter((name) => name.endsWith('.js'))
    .map((name) => [name, gzipSync(readFileSync(join(build.assets, name)), { level: 9 }).length / 1024]),
)

/** A file plus every file it imports statically, as Vite writes them (`from"./name.js"`). */
function closure(names: Iterable<string>): Set<string> {
  const seen = new Set<string>()
  const queue = [...names]
  while (queue.length) {
    const name = queue.pop()!
    if (seen.has(name) || !kbOf.has(name)) continue
    seen.add(name)
    const code = readFileSync(join(build!.assets, name), 'utf8')
    for (const match of code.matchAll(/(?:from|import)\s*["']\.\/([\w.-]+\.js)["']/g)) queue.push(match[1]!)
  }
  return seen
}

const sizeOf = (names: Set<string>) => [...names].reduce((sum, name) => sum + (kbOf.get(name) ?? 0), 0)

type ManifestRoute = { children?: string[]; preloads?: string[] }

/** TanStack Start's manifest: route id → its children and the /assets files it preloads. */
async function routeManifest(): Promise<Record<string, ManifestRoute> | null> {
  if (!existsSync(build!.server)) return null
  const file = readdirSync(build!.server, { recursive: true, encoding: 'utf8' }).find((path) =>
    /(^|\/)_?tanstack-start-manifest[^/]*\.m?js$/.test(path),
  )
  if (!file) return null
  const module = (await import(pathToFileURL(join(build!.server, file)).href)) as {
    tsrStartManifest?: () => { routes: Record<string, ManifestRoute> }
  }
  return module.tsrStartManifest?.().routes ?? null
}

const assetName = (path: string) => path.replace(/^.*\/assets\//, '')
const problems: string[] = []

const total = sizeOf(new Set(kbOf.keys()))
console.log(`Browser JavaScript (gzipped): ${total.toFixed(2)} KB in ${kbOf.size} files, ${room('the total', total, BUDGET_KB.total)}`)
if (total > BUDGET_KB.total) problems.push(`total ${total.toFixed(1)} KB is over the ${BUDGET_KB.total} KB budget`)

const routes = await routeManifest()
if (!routes?.__root__) {
  console.warn('! No TanStack Start manifest found: per-page budgets skipped.')
} else {
  const parentOf = new Map<string, string>()
  for (const [id, route] of Object.entries(routes)) for (const child of route.children ?? []) parentOf.set(child, id)
  const preloadsOf = (id: string) => (routes[id]?.preloads ?? []).map(assetName)

  const shell = closure(preloadsOf('__root__'))
  const shellKb = sizeOf(shell)
  console.log(`  ${shellKb.toFixed(2).padStart(7)} KB  shell (every page)  ${room('the shell', shellKb, BUDGET_KB.shell)}`)
  if (shellKb > BUDGET_KB.shell)
    problems.push(`the shell (${[...shell].join(', ')}) is ${shellKb.toFixed(1)} KB, over its ${BUDGET_KB.shell} KB budget`)

  const parts = JSON.parse(readFileSync(madeOf, 'utf8')) as BrowserFiles
  const files = Object.fromEntries(Object.entries(parts).map(([file, modules]) => [file.replace(/^(.*\/)?assets\//, ''), modules]))
  const isAdmin = (id: string) => /\/_accounts\/admin(\/|$)/.test(id)
  if (Object.keys(routes).some(isAdmin)) {
    const start = Object.keys(routes).flatMap((id) => (isAdmin(id) ? [] : preloadsOf(id)))
    problems.push(...adminLeaks(files, start, closure))
    // Measuring nothing would pass: the panel must be somewhere for the check to mean something.
    if (!Object.values(files).some((modules) => Object.keys(modules).some((id) => ADMIN_MODULE.test(id))))
      problems.push("no file holds anything of /admin's: this check no longer sees it")
  }

  for (const id of Object.keys(routes).filter((id) => id !== '__root__' && preloadsOf(id).length)) {
    const own: string[] = []
    for (let at: string | undefined = id; at; at = parentOf.get(at)) own.push(...preloadsOf(at))
    const page = closure(own)
    const pageKb = sizeOf(page)
    const extra = pageKb - sizeOf(new Set([...page].filter((name) => shell.has(name))))
    console.log(
      `  ${pageKb.toFixed(2).padStart(7)} KB  ${id}  (+${extra.toFixed(1)} KB of its own; ${room(`page ${id}`, pageKb, BUDGET_KB.page)})`,
    )
    if (pageKb > BUDGET_KB.page) problems.push(`page ${id} loads ${pageKb.toFixed(1)} KB, over the ${BUDGET_KB.page} KB budget per page`)
  }
}

for (const warning of warnings) console.warn(`! ${warning}: close to the limit`)
if (problems.length) {
  for (const problem of problems) console.error(`✗ ${problem}`)
  process.exit(1)
}
