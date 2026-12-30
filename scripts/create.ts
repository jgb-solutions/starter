#!/usr/bin/env bun
/**
 * Creates a new project from the template.
 *
 *   bun scripts/create.ts <folder> --stack TanStack-on-Cloudflare|TanStack-on-Bun
 *     [--accounts] [--mobile] [--worker]
 *     [--name "Display Name"] [--description "..."] [--no-install]
 *
 * The stacks, the add-ons and what can't be combined: scripts/lib/stacks.ts.
 *
 * The folder may already exist (for example with a docs/ folder or a README). Existing files are
 * never overwritten: they're listed at the end so they can be merged by hand.
 */
import { spawnSync } from 'node:child_process'
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { basename, dirname, join, relative, resolve } from 'node:path'
import { parseArgs } from 'node:util'
import { addAdmin } from './add-admin'
import { addMobile } from './add-mobile'
import { addWorker } from './add-worker'
import { escapeFor } from './lib/escape'
import { mergeRules } from './lib/rules'
import {
  describeSetup,
  layersFor,
  OLD_VARIANTS,
  authFlag,
  Refusal,
  REMOVED,
  resolveSetup,
  type Setup,
  setupFromVariant,
  STACKS,
  starterFile as starterRecord,
  variantDeprecation,
} from './lib/stacks'

const ROOT = resolve(import.meta.dir, '..')
const TEMPLATE = join(ROOT, 'template')

/** Files whose contents get the placeholders replaced. Everything else is copied as is. */
const TEXT_FILE =
  /\.(ts|tsx|js|mjs|cjs|json|jsonc|webmanifest|md|css|html|svg|txt|yml|yaml|toml|sql|example)$|^\.[a-z]+(rc|ignore)$|^\.env\.example$/

export function slugify(text: string): string {
  return text
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
}

/**
 * The project's E2E port, picked from its slug so it stays the same if the project is created again.
 * 20000–29999 sits clear of the usual dev servers and below the ports the OS hands out on its own.
 */
export function e2ePort(slug: string): number {
  let hash = 2166136261 // FNV-1a
  for (const char of slug) hash = Math.imul(hash ^ char.charCodeAt(0), 16777619) >>> 0
  return 20000 + (hash % 10000)
}

function walk(dir: string): string[] {
  if (!existsSync(dir)) return []
  return readdirSync(dir).flatMap((entry) => {
    const full = join(dir, entry)
    return statSync(full).isDirectory() ? walk(full) : [full]
  })
}

type PackageJson = Record<string, unknown> & {
  scripts?: Record<string, string>
  dependencies?: Record<string, string>
  devDependencies?: Record<string, string>
  /** package.variant.json only: scripts and dependencies from earlier layers to drop. */
  remove?: { scripts?: string[]; dependencies?: string[]; devDependencies?: string[] }
}

function sortKeys(obj: Record<string, string> | undefined) {
  return obj ? Object.fromEntries(Object.entries(obj).sort(([a], [b]) => a.localeCompare(b))) : obj
}

function without(obj: Record<string, string> | undefined, keys: string[] = []) {
  return obj ? Object.fromEntries(Object.entries(obj).filter(([key]) => !keys.includes(key))) : obj
}

/**
 * Adds a layer's scripts and dependencies (package.variant.json) to the base package.json, and
 * drops the ones listed under its "remove" key.
 */
function mergePackage(base: PackageJson, extra: PackageJson): PackageJson {
  const { remove = {}, ...add } = extra
  return {
    ...base,
    // Layer scripts first (dev, build…) for a readable order, and layer values win on a clash.
    scripts: without({ ...add.scripts, ...base.scripts, ...add.scripts }, remove.scripts),
    dependencies: sortKeys(without({ ...base.dependencies, ...add.dependencies }, remove.dependencies)),
    devDependencies: sortKeys(without({ ...base.devDependencies, ...add.devDependencies }, remove.devDependencies)),
  }
}

/** A layer's starter.remove.json: paths from earlier layers to leave out ("dir/" drops a whole folder). */
function readRemovals(dir: string): string[] {
  const file = join(dir, 'starter.remove.json')
  return existsSync(file) ? (JSON.parse(readFileSync(file, 'utf8')) as string[]) : []
}

export { escapeFor } from './lib/escape'

export type CreateOptions = {
  target: string
  /** The stack and add-ons. */
  setup: Setup
  name?: string
  description?: string
  install?: boolean
  quiet?: boolean
}

export function createProject(opts: CreateOptions) {
  const target = resolve(opts.target)
  const name = opts.name ?? basename(target)
  const slug = slugify(basename(target))
  const description = opts.description ?? `${name}.`
  // The local date, not UTC: a project made on the evening of the 20th in Toronto is dated the 20th.
  const now = new Date()
  const today = [now.getFullYear(), now.getMonth() + 1, now.getDate()].map((part) => String(part).padStart(2, '0')).join('-')
  const log = opts.quiet ? () => {} : console.log
  // Refusals (combinations not built yet) come before anything is written.
  const layers = layersFor(opts.setup)
  const setup = opts.setup
  const label = describeSetup(setup)

  // 1. Collect files layer by layer (base, the stack, then the database…): a later layer's file
  //    replaces an earlier one at the same path. package.variant.json and AGENTS.variant.md files are
  //    kept aside.
  const files = new Map<string, string>()
  const packageExtras = new Map<string, string[]>()
  const ruleExtras: string[] = []
  for (const layer of layers) {
    const dir = join(TEMPLATE, layer)
    for (const path of readRemovals(dir)) {
      for (const rel of [...files.keys()]) if (path.endsWith('/') ? rel.startsWith(path) : rel === path) files.delete(rel)
    }
    for (const file of walk(dir)) {
      const rel = relative(dir, file)
      if (rel === 'starter.remove.json') continue
      if (rel === 'AGENTS.variant.md') ruleExtras.push(file)
      else if (basename(rel) === 'package.variant.json') {
        const pkgRel = join(dirname(rel), 'package.json')
        packageExtras.set(pkgRel, [...(packageExtras.get(pkgRel) ?? []), file])
      } else files.set(rel, file)
    }
  }

  // 2. Merge each layer's package.variant.json into the matching package.json, in layer order.
  const packages = new Map<string, PackageJson>()
  for (const [pkgRel, extras] of packageExtras) {
    let pkg = JSON.parse(readFileSync(files.get(pkgRel)!, 'utf8')) as PackageJson
    for (const extra of extras) pkg = mergePackage(pkg, JSON.parse(readFileSync(extra, 'utf8')))
    packages.set(pkgRel, pkg)
  }

  // A layer's AGENTS.variant.md replaces the sections of the project rules it has its own version of.
  const rules = ruleExtras.reduce(
    (text, file) => mergeRules(text, readFileSync(file, 'utf8')),
    readFileSync(files.get('AGENTS.md')!, 'utf8'),
  )

  const fill = (text: string, file: string) =>
    text
      .replaceAll('__APP_NAME__', escapeFor(file, name))
      .replaceAll('__APP_SLUG__', slug)
      .replaceAll('__APP_DESCRIPTION__', escapeFor(file, description))
      .replaceAll('__TODAY__', today)
      .replaceAll('__STACK__', label)
      .replaceAll('__E2E_PORT__', String(e2ePort(slug)))

  // 3. Write, never overwriting what's already in the folder.
  mkdirSync(target, { recursive: true })
  const skipped: string[] = []
  const written: string[] = []
  for (const [rel, src] of [...files].sort(([a], [b]) => a.localeCompare(b))) {
    // File names can carry the project's slug too (architecture/__APP_SLUG__-architecture.svg).
    const out = rel.replaceAll('__APP_SLUG__', slug)
    const dest = join(target, out)
    if (existsSync(dest)) {
      skipped.push(out)
      continue
    }
    mkdirSync(dirname(dest), { recursive: true })
    written.push(out)
    if (packages.has(rel)) writeFileSync(dest, JSON.stringify(JSON.parse(fill(JSON.stringify(packages.get(rel)), rel)), null, 2) + '\n')
    else if (rel === 'AGENTS.md') writeFileSync(dest, fill(rules, rel))
    else if (TEXT_FILE.test(basename(rel))) writeFileSync(dest, fill(readFileSync(src, 'utf8'), rel))
    else cpSync(src, dest)
  }

  // 4. Record where the project came from, so updates from the template can be applied later.
  //    v2 records the stack and add-ons; add-admin and add-mobile set auth and mobile when they run.
  const templateCommit = spawnSync('git', ['rev-parse', '--short', 'HEAD'], { cwd: ROOT, encoding: 'utf8' }).stdout.trim() || 'unknown'
  const starterFile = join(target, '.starter.json')
  if (!existsSync(starterFile)) {
    const record = starterRecord({ ...setup, auth: null, mobile: false, worker: false }, templateCommit, today)
    writeFileSync(starterFile, JSON.stringify(record, null, 2) + '\n')
  }

  if (!existsSync(join(target, '.git'))) spawnSync('git', ['init', '-b', 'main', '-q'], { cwd: target })

  if (opts.install !== false) {
    log('Installing dependencies…')
    const result = spawnSync('bun', ['install'], { cwd: target, stdio: opts.quiet ? 'ignore' : 'inherit' })
    if (result.status !== 0) throw new Error('bun install failed')
    // Cloudflare: generate the Worker's binding types (worker-configuration.d.ts).
    const web = JSON.parse(readFileSync(join(target, 'apps/web/package.json'), 'utf8')) as PackageJson
    // Format what we wrote with bun fmt: filled-in names and descriptions can change line lengths.
    // Files it has no parser for (.sql, .toml…) are reported and skipped.
    spawnSync('bun', ['fmt', ...written.filter((rel) => TEXT_FILE.test(basename(rel)) && !rel.endsWith('.svg'))], {
      cwd: target,
      stdio: 'ignore',
    })
    if (web.scripts?.['cf-typegen'])
      spawnSync('bun', ['run', 'cf-typegen'], { cwd: join(target, 'apps/web'), stdio: opts.quiet ? 'ignore' : 'inherit' })
  }

  // 5. Add-ons chosen on the command line, through the same scripts as on an existing project.
  if (setup.auth) addAdmin(target, { install: opts.install, quiet: opts.quiet })
  if (setup.mobile) addMobile(target, { install: opts.install, quiet: opts.quiet })
  if (setup.worker) addWorker(target, { install: opts.install, quiet: opts.quiet })

  log(`\nCreated ${name}: ${label}, in ${target}`)
  if (skipped.length) {
    log(`\nThese files already existed and were left as they were. Merge them by hand with the template's version:`)
    for (const rel of skipped) log(`  ${rel}`)
  }
  log(`\nNext: cd ${relative(process.cwd(), target) || '.'} && bun run dev`)
  return { target, skipped }
}

const USAGE = `Usage: bun scripts/create.ts <folder> --stack <${STACKS.join('|')}>
         [--accounts] [--mobile] [--worker] [--name "Display Name"] [--description "..."] [--no-install]

  --stack     TanStack-on-Cloudflare (Workers, D1) or TanStack-on-Bun (Docker on your own server through Dokploy, bun:sqlite),
              in any case. Both come with Drizzle and SQLite.
  --accounts  Accounts and /admin with Better Auth (users in the app's own SQLite database).
  --mobile    Adds the Expo app (apps/mobile).
  --worker    TanStack-on-Bun only: apps/worker, the typed oRPC Worker for calls that must leave from Cloudflare's network.
  --upstream  The old name of --worker: still works, with a warning.
  --variant   Deprecated: the old variant names (${OLD_VARIANTS.join(', ')}).`

function parseCli() {
  return parseArgs({
    args: Bun.argv.slice(2),
    allowPositionals: true,
    options: {
      stack: { type: 'string' },
      // Removed (2026-11-22); still parsed so it's refused with a one-line message instead of an unknown-option error.
      deploy: { type: 'string' },
      db: { type: 'string' }, // removed (2026-11-22), refused like --deploy
      accounts: { type: 'boolean' },
      auth: { type: 'string' }, // old flag: better-auth warns, clerk is refused (authFlag)
      mobile: { type: 'boolean' },
      worker: { type: 'boolean' },
      upstream: { type: 'boolean' }, // the old name of --worker (2026-11-22)
      yes: { type: 'boolean', short: 'y' }, // no questions left to skip; still accepted
      variant: { type: 'string' },
      name: { type: 'string' },
      description: { type: 'string' },
      'no-install': { type: 'boolean' },
      help: { type: 'boolean', short: 'h' },
    },
  })
}

if (import.meta.main) {
  let cli: ReturnType<typeof parseCli>
  try {
    cli = parseCli()
  } catch (error) {
    console.error(`${error instanceof Error ? error.message : error}\n\n${USAGE}`)
    process.exit(1)
  }
  const { values, positionals } = cli
  if (values.help || positionals.length !== 1 || (!values.stack && !values.variant)) {
    console.log(USAGE)
    process.exit(values.help ? 0 : 1)
  }
  if (existsSync(join(resolve(positionals[0]), '.starter.json'))) {
    console.error('That folder was already created from the template (.starter.json exists).')
    process.exit(1)
  }
  try {
    if (values.auth !== undefined) console.warn(authFlag(values.auth))
    if (values.upstream) console.warn('--upstream is now --worker (the add-on is apps/worker since 2026-11-22): next time use --worker.')
    let setup: Setup
    if (values.variant) {
      if (values.deploy) throw new Refusal(REMOVED.deploy)
      if (values.db) throw new Refusal(REMOVED.db)
      if (values.stack) throw new Refusal('Use either --variant (deprecated) or --stack.')
      if (!(OLD_VARIANTS as readonly string[]).includes(values.variant)) throw new Refusal(USAGE)
      const old = setupFromVariant(values.variant)
      if (!old) throw new Refusal(variantDeprecation(values.variant))
      // worker is left out: old bun-sqlite projects had the untyped stub; the typed add-on is separate.
      setup = resolveSetup({ stack: old.stack, worker: false, accounts: values.accounts, auth: values.auth, mobile: values.mobile })
      console.warn(variantDeprecation(values.variant))
    } else {
      setup = resolveSetup({ ...values, stack: values.stack!, worker: values.worker || values.upstream })
    }
    createProject({ target: positionals[0], setup, name: values.name, description: values.description, install: !values['no-install'] })
  } catch (error) {
    console.error(error instanceof Error ? error.message : error)
    process.exit(1)
  }
}
