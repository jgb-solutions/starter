/**
 * What check-variants.ts checks, by name (scripts/lib/stacks.ts): one check per stack,
 * `cloudflare` and `bun`, and one all-add-ons project per stack, `cloudflare-all` and `bun-all`
 *. Every pull request runs the stack checks (.github/workflows/check.yml);
 * every push to main and the nightly run also run the all-add-ons ones (.github/workflows/nightly.yml).
 * Pure data and functions: checks.test.ts covers the names.
 */
import { resolveSetup, type Setup } from './stacks'

export type Check = {
  setup: Setup
  /** Also add and check the Worker (TanStack-on-Bun only). */
  worker?: boolean
  /** Every add-on at once, through create.ts's flags, then the full checks (browser tests included). */
  allAddOns?: boolean
  /** Runs on main and nightly, not on every pull request. */
  nightly?: boolean
}

const setup = resolveSetup

/**
 * Each stack with SQLite built in, then each add-on that applies on top, one at a time (accounts with
 * Better Auth, the Expo app, and the Worker on Bun); then each stack with every add-on at once
 * (Bun with worker + mobile + accounts, Cloudflare with mobile + accounts).
 */
export const CHECKS: Record<string, Check> = {
  cloudflare: { setup: setup({ stack: 'TanStack-on-Cloudflare' }) },
  bun: { setup: setup({ stack: 'TanStack-on-Bun' }), worker: true },
  'cloudflare-all': {
    setup: setup({ stack: 'TanStack-on-Cloudflare', accounts: true, mobile: true }),
    allAddOns: true,
    nightly: true,
  },
  'bun-all': {
    setup: setup({ stack: 'TanStack-on-Bun', accounts: true, mobile: true, worker: true }),
    allAddOns: true,
    nightly: true,
  },
}

/** The checks' earlier names, still accepted with a warning. */
export const OLD_CHECK_NAMES: Record<string, string> = {
  'cloudflare-d1': 'cloudflare',
  'cloudflare-sqlite': 'cloudflare',
  'bun-sqlite': 'bun',
  'bun-docker-sqlite': 'bun',
  'bun-docker-sqlite-all': 'bun-all',
}

export const PULL_REQUEST_CHECKS = Object.keys(CHECKS).filter((name) => !CHECKS[name]!.nightly)
export const NIGHTLY_CHECKS = Object.keys(CHECKS).filter((name) => CHECKS[name]!.nightly)

/** A check by its name or its old name (with a warning to use the new one), or an error listing the names. */
export function findCheck(name: string): { name: string; check: Check; warning?: string } | { error: string } {
  const renamed = OLD_CHECK_NAMES[name]
  const current = renamed ?? name
  const check = CHECKS[current]
  if (!check) return { error: `Unknown check: ${name}. Choose from ${Object.keys(CHECKS).join(', ')}.` }
  return renamed ? { name: current, check, warning: `"${name}" is now "${current}".` } : { name: current, check }
}

/**
 * What a failed step prints: its last lines, 400 in CI (where nobody can scroll back to rerun it) and 40
 * locally. Every step uses it: the add-on steps printed 40 lines in CI, which cut a flaky test's error off
 * and left only "(fail) (unnamed)" (an earlier bug in this starter).
 */
export function failureOutput(result: { stdout: string; stderr: string }, ci = Boolean(process.env.GITHUB_ACTIONS)): string {
  return (result.stdout + result.stderr)
    .split('\n')
    .slice(ci ? -400 : -40)
    .join('\n')
}
