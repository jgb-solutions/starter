/**
 * The two stacks and their add-ons (scripts/lib/stacks.ts): names, the refusals, which template layers
 * a project gets, and `.starter.json` (v2, plus the old v1 `variant` key, mapped).
 *
 * Pure functions only: create.ts and the add-on scripts call them, and stacks.test.ts covers every rule.
 */
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

export const STACKS = ['TanStack-on-Cloudflare', 'TanStack-on-Bun'] as const
export type Stack = (typeof STACKS)[number]

/**
 * Where a TanStack-on-Bun app runs: Docker on your own server, through Dokploy. Vercel left the starter
 *, so this is always docker; the field stays for `.starter.json`.
 */
export const DEPLOYS = ['docker'] as const
export type Deploy = (typeof DEPLOYS)[number]

/**
 * The database: SQLite through Drizzle, built into both stacks: D1 on Cloudflare,
 * a bun:sqlite file on the server. Postgres and the no-database setup left; the field stays for
 * `.starter.json`.
 */
export const DBS = ['sqlite'] as const
export type Db = (typeof DBS)[number]

/** Accounts and /admin: Better Auth only (Clerk left the starter). */
export const AUTHS = ['better-auth'] as const
export type Auth = (typeof AUTHS)[number]

export type Setup = {
  stack: Stack
  /** Only on TanStack-on-Bun; null on TanStack-on-Cloudflare. */
  deploy: Deploy | null
  db: Db
  auth: Auth | null
  mobile: boolean
  worker: boolean
}

/** What the person asked for, before defaults and refusals. Strings, as they come from the command line. */
export type SetupInput = {
  stack?: string
  deploy?: string
  db?: string
  /** The accounts add-on (`--accounts`). */
  accounts?: boolean
  /** The old flag: `better-auth` still works, `clerk` is refused (authFlag). */
  auth?: string
  mobile?: boolean
  worker?: boolean
}

/** A combination that can't work (or isn't built yet). The message says what to do instead. */
export class Refusal extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'Refusal'
  }
}

/** What the options that left the starter say when they're passed. */
export const REMOVED = {
  deploy: '--deploy was removed from the starter (2026-11-22): TanStack-on-Bun always deploys with Docker, and Vercel is gone.',
  clerk: '--auth clerk was removed from the starter (2026-11-22): accounts use Better Auth (--accounts).',
  db: '--db was removed from the starter (2026-11-22): both stacks come with SQLite (D1, or bun:sqlite), so leave it out.',
} as const

/** What the add-on scripts say about a project on a setup the starter no longer has (Postgres, Vercel, Clerk, no database). */
export const LEFT_THE_STARTER =
  "This project's setup (Postgres, Vercel, Clerk or no database) left the starter on 2026-11-22, so its add-on scripts can't be applied to it anymore."

const pick = <T extends string>(values: readonly T[], value: string, flag: string): T => {
  const found = values.find((v) => v.toLowerCase() === value.trim().toLowerCase())
  if (!found) throw new Refusal(`--${flag} ${value} isn't one of: ${values.join(', ')}.`)
  return found
}

/**
 * The old `--auth` flag: `clerk` is refused (one line), `better-auth` still works and returns a
 * warning naming what to use instead (`--accounts`, or `add-admin.ts <folder>`).
 */
export function authFlag(value: string, instead = '--accounts'): string {
  const auth = value.trim().toLowerCase()
  if (auth === 'clerk') throw new Refusal(REMOVED.clerk)
  pick(AUTHS, auth, 'auth')
  return `--auth better-auth is deprecated: accounts are always Better Auth now, so next time use ${instead}.`
}

/** Accepts the stack names in any case: `--stack tanstack-on-bun`. */
export const parseStack = (value: string): Stack => pick(STACKS, value, 'stack')

/** Checks a combination and fills in the rest: SQLite on both stacks, Docker on TanStack-on-Bun. */
export function resolveSetup(input: SetupInput): Setup {
  if (!input.stack) throw new Refusal(`--stack is required: ${STACKS.join(' or ')}.`)
  const stack = parseStack(input.stack)
  if (input.db !== undefined) throw new Refusal(REMOVED.db)
  if (input.auth !== undefined) authFlag(input.auth)
  const auth: Auth | null = input.accounts || input.auth !== undefined ? 'better-auth' : null

  if (input.deploy) throw new Refusal(REMOVED.deploy)
  const deploy: Deploy | null = stack === 'TanStack-on-Cloudflare' ? null : 'docker'
  if (input.worker && stack === 'TanStack-on-Cloudflare')
    throw new Refusal(
      "TanStack-on-Cloudflare apps already run on Cloudflare, so they never need the Worker: fetch from the app's own server.",
    )

  return { stack, deploy, db: 'sqlite', auth, mobile: Boolean(input.mobile), worker: Boolean(input.worker) }
}

/**
 * Template layers, applied in order (a later layer's file replaces an earlier one at the same path).
 * Add-ons (auth, mobile, worker) aren't layers: their scripts run after the project is written.
 */
export function layersFor(setup: Setup): string[] {
  if (setup.stack === 'TanStack-on-Cloudflare') return ['base', 'stack-cloudflare', 'db-d1']
  // Your own server through Dokploy: Bun as the runtime, Dragonfly, the edge cache with targeted purges.
  return ['base', 'stack-bun', 'deploy-docker', 'db-sqlite-bun']
}

/** A one-line description for logs and generated docs: "TanStack-on-Bun (docker, sqlite)". */
export const describeSetup = (setup: Setup) =>
  `${setup.stack} (${[setup.deploy, setup.db, setup.auth, setup.mobile && 'mobile', setup.worker && 'worker'].filter(Boolean).join(', ')})`

// ---------------------------------------------------------------------------------------------
// .starter.json

/** The variant names projects were created with before the two stacks (`.starter.json` v1). */
export const OLD_VARIANTS = ['cloudflare-d1', 'cloudflare-postgres', 'vercel-postgres', 'cloudflare-static', 'bun-sqlite'] as const
export type OldVariant = (typeof OLD_VARIANTS)[number]

/** The old variants as setups (scripts/lib/stacks.ts), to read old `.starter.json` files. cloudflare-static (retired) has none: no stack, no server. */
export function setupFromVariant(variant: string): Setup | null {
  const base = { auth: null, mobile: false, worker: false }
  switch (variant) {
    case 'cloudflare-d1':
      return { ...base, stack: 'TanStack-on-Cloudflare', deploy: null, db: 'sqlite' }
    case 'cloudflare-postgres':
    case 'vercel-postgres':
      throw new Refusal(LEFT_THE_STARTER)
    case 'bun-sqlite':
      // Projects created as bun-sqlite before step 2 came with apps/upstream (the old untyped stub).
      return { ...base, stack: 'TanStack-on-Bun', deploy: 'docker', db: 'sqlite', worker: true }
    case 'cloudflare-static':
      return null
    default:
      throw new Refusal(`Unknown variant "${variant}" in .starter.json.`)
  }
}

/** The create.ts flag for a setup's stack: `--stack TanStack-on-Bun`. */
export const stackFlags = (setup: Pick<Setup, 'stack'>) => `--stack ${setup.stack}`

/** What `create.ts --variant <old>` says: the flags to use instead, or where static sites went. */
export function variantDeprecation(variant: string): string {
  const setup = setupFromVariant(variant)
  if (!setup)
    return "Static sites left the starter: use Astro, or EmDash for a site with a CMS, chosen per project (the starter's docs/STATIC-SITES.md)."
  return `--variant is deprecated: next time use ${stackFlags(setup)}.`
}

export type StarterFileV2 = {
  template: 'starter'
  version: 2
  stack: Stack
  deploy: Deploy | null
  db: Db
  auth: Auth | null
  mobile: boolean
  worker: boolean
  templateCommit: string
  created: string
}

export const starterFile = (setup: Setup, templateCommit: string, created: string): StarterFileV2 => ({
  template: 'starter',
  version: 2,
  stack: setup.stack,
  deploy: setup.deploy,
  db: setup.db,
  auth: setup.auth,
  mobile: setup.mobile,
  worker: setup.worker,
  templateCommit,
  created,
})

/** A project's setup as the add-on scripts see it, whichever version its `.starter.json` is. */
export type ProjectStarter = {
  /** null for a static site (the retired cloudflare-static): no server, so no add-ons. */
  setup: Setup | null
  /** The raw file, to write back with changes. */
  raw: Record<string, unknown>
}

/** Reads `.starter.json` v2 as is, and maps v1 (`variant`, `admin`, `mobile`) to the same shape. */
export function parseStarter(raw: Record<string, unknown>): ProjectStarter {
  if (raw.version === 2) {
    if (raw.deploy === 'vercel' || raw.db !== 'sqlite' || (raw.auth && raw.auth !== 'better-auth')) throw new Refusal(LEFT_THE_STARTER)
    const setup: Setup = {
      stack: parseStack(String(raw.stack)),
      deploy: raw.deploy ? pick(DEPLOYS, String(raw.deploy), 'deploy') : null,
      db: 'sqlite',
      auth: raw.auth ? 'better-auth' : null,
      mobile: raw.mobile === true,
      // `upstream` is the key's name before 2026-11-22 (apps/upstream); those projects keep their folder.
      worker: raw.worker === true || raw.upstream === true,
    }
    return { setup, raw }
  }
  if (typeof raw.variant !== 'string') throw new Refusal('.starter.json has neither "version": 2 nor a "variant".')
  const mapped = setupFromVariant(raw.variant)
  if (!mapped) return { setup: null, raw }
  // v1 files only knew Clerk's `admin: true`; Better Auth projects also have `auth: "better-auth"`.
  if (raw.admin === true && raw.auth !== 'better-auth') throw new Refusal(LEFT_THE_STARTER)
  return { setup: { ...mapped, auth: raw.admin === true ? 'better-auth' : null, mobile: raw.mobile === true }, raw }
}

export function readStarter(projectDir: string): ProjectStarter {
  const file = join(projectDir, '.starter.json')
  if (!existsSync(file)) throw new Refusal(`${projectDir} wasn't created from the starter (no .starter.json).`)
  return parseStarter(JSON.parse(readFileSync(file, 'utf8')) as Record<string, unknown>)
}

/**
 * Records an add-on in `.starter.json`, in the file's own version: v1 files keep their keys
 * (`admin: true`, plus `auth: "better-auth"`), v2 files set the v2 key (`auth: "better-auth"`). Projects move to v2 when recreated.
 */
export function withAddOn(starter: ProjectStarter, addOn: Auth | 'mobile' | 'worker'): Record<string, unknown> {
  const v2 = starter.raw.version === 2
  if (addOn === 'better-auth')
    // v1 files only knew Clerk's `admin: true`; they also name Better Auth so a later script can tell.
    return v2 ? { ...starter.raw, auth: addOn } : { ...starter.raw, admin: true, auth: addOn }
  return { ...starter.raw, [addOn]: true }
}
