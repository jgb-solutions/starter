import { describe, expect, test } from 'bun:test'
import {
  describeSetup,
  layersFor,
  authFlag,
  LEFT_THE_STARTER,
  OLD_VARIANTS,
  parseStack,
  parseStarter,
  Refusal,
  REMOVED,
  resolveSetup,
  type Setup,
  setupFromVariant,
  starterFile,
  variantDeprecation,
  withAddOn,
} from './stacks'

const refusal = (fn: () => unknown) => {
  try {
    fn()
  } catch (error) {
    expect(error).toBeInstanceOf(Refusal)
    return (error as Error).message
  }
  throw new Error('expected a refusal')
}

describe('stack names', () => {
  test('are accepted in any case and come back exactly so', () => {
    expect(parseStack('tanstack-on-bun')).toBe('TanStack-on-Bun')
    expect(parseStack('TANSTACK-ON-CLOUDFLARE')).toBe('TanStack-on-Cloudflare')
  })
  test('an unknown stack is refused with the choices', () => {
    expect(refusal(() => parseStack('next-on-vercel'))).toContain('TanStack-on-Cloudflare, TanStack-on-Bun')
  })
  test('--stack is required', () => {
    expect(refusal(() => resolveSetup({}))).toContain('--stack is required')
  })
})

describe('defaults', () => {
  test('TanStack-on-Bun always deploys with Docker', () => {
    expect(resolveSetup({ stack: 'TanStack-on-Bun' }).deploy).toBe('docker')
  })
  test('TanStack-on-Cloudflare has no deploy target', () => {
    expect(resolveSetup({ stack: 'TanStack-on-Cloudflare' }).deploy).toBeNull()
  })
  test('no add-ons unless asked', () => {
    expect(resolveSetup({ stack: 'TanStack-on-Cloudflare' })).toEqual({
      stack: 'TanStack-on-Cloudflare',
      deploy: null,
      db: 'sqlite',
      auth: null,
      mobile: false,
      worker: false,
    })
  })
})

describe('refusals, one per rule', () => {
  test('--deploy and --db (any value, any stack) were removed: one line each', () => {
    for (const deploy of ['docker', 'vercel'])
      for (const stack of ['TanStack-on-Bun', 'TanStack-on-Cloudflare'])
        expect(refusal(() => resolveSetup({ stack, deploy }))).toBe(REMOVED.deploy)
    for (const db of ['sqlite', 'postgres', 'none']) expect(refusal(() => resolveSetup({ stack: 'TanStack-on-Bun', db }))).toBe(REMOVED.db)
    for (const line of Object.values(REMOVED)) expect(line).not.toContain('\n')
  })
  test('the Worker on TanStack-on-Cloudflare', () => {
    expect(refusal(() => resolveSetup({ stack: 'TanStack-on-Cloudflare', worker: true }))).toContain('never need the Worker')
  })
  test('accounts are Better Auth: --accounts, or the old --auth better-auth (with a warning); --auth clerk is refused', () => {
    expect(resolveSetup({ stack: 'TanStack-on-Bun', accounts: true }).auth).toBe('better-auth')
    expect(resolveSetup({ stack: 'TanStack-on-Bun', auth: 'better-auth' }).auth).toBe('better-auth')
    expect(authFlag('Better-Auth')).toContain('next time use --accounts')
    expect(authFlag('better-auth', 'add-admin.ts <folder>')).toContain('next time use add-admin.ts <folder>')
    expect(refusal(() => resolveSetup({ stack: 'TanStack-on-Bun', auth: 'clerk' }))).toBe(REMOVED.clerk)
    expect(refusal(() => authFlag('auth0'))).toContain("isn't one of: better-auth")
  })
})

describe('layers', () => {
  const setup = (s: Partial<Setup> & Pick<Setup, 'stack'>): Setup => ({
    deploy: null,
    db: 'sqlite',
    auth: null,
    mobile: false,
    worker: false,
    ...s,
  })

  test('the built combinations get the same layers as their old variants', () => {
    expect(layersFor(setup({ stack: 'TanStack-on-Cloudflare' }))).toEqual(['base', 'stack-cloudflare', 'db-d1'])
    expect(layersFor(setup({ stack: 'TanStack-on-Bun', deploy: 'docker' }))).toEqual([
      'base',
      'stack-bun',
      'deploy-docker',
      'db-sqlite-bun',
    ])
  })
  test('add-ons add no layers (their scripts run after)', () => {
    expect(layersFor(setup({ stack: 'TanStack-on-Bun', deploy: 'docker', worker: true, auth: 'better-auth' }))).toEqual([
      'base',
      'stack-bun',
      'deploy-docker',
      'db-sqlite-bun',
    ])
  })
})

describe('.starter.json', () => {
  test('the old SQLite variants map to a stack (the retired cloudflare-static to none)', () => {
    const kept = ['cloudflare-d1', 'bun-sqlite', 'cloudflare-static']
    const mapped = Object.fromEntries(kept.map((v) => [v, setupFromVariant(v) && describeSetup(setupFromVariant(v)!)]))
    expect(mapped).toEqual({
      'cloudflare-d1': 'TanStack-on-Cloudflare (sqlite)',
      'bun-sqlite': 'TanStack-on-Bun (docker, sqlite, worker)',
      'cloudflare-static': null,
    })
  })
  test('projects on Postgres, Vercel or no database are refused with one line (their setup left the starter)', () => {
    for (const variant of ['cloudflare-postgres', 'vercel-postgres'])
      expect(refusal(() => setupFromVariant(variant))).toBe(LEFT_THE_STARTER)
    const v2 = { template: 'starter', version: 2, stack: 'TanStack-on-Bun', auth: null, mobile: false, worker: false }
    expect(refusal(() => parseStarter({ ...v2, deploy: 'docker', db: 'sqlite', auth: 'clerk' }))).toBe(LEFT_THE_STARTER)
    expect(refusal(() => parseStarter({ template: 'starter', variant: 'cloudflare-d1', admin: true }))).toBe(LEFT_THE_STARTER)
    expect(refusal(() => parseStarter({ ...v2, deploy: 'vercel', db: 'postgres' }))).toBe(LEFT_THE_STARTER)
    expect(refusal(() => parseStarter({ ...v2, stack: 'TanStack-on-Cloudflare', deploy: null, db: 'postgres' }))).toBe(LEFT_THE_STARTER)
    expect(refusal(() => parseStarter({ ...v2, deploy: 'docker', db: 'none' }))).toBe(LEFT_THE_STARTER)
  })
  test('v1 files keep working, with admin and mobile mapped', () => {
    const { setup } = parseStarter({ template: 'starter', variant: 'cloudflare-d1', admin: true, auth: 'better-auth', mobile: true })
    expect(setup).toMatchObject({ stack: 'TanStack-on-Cloudflare', auth: 'better-auth', mobile: true })
    expect(parseStarter({ variant: 'cloudflare-static' }).setup).toBeNull()
  })
  test('an unknown v1 variant is refused', () => {
    expect(refusal(() => parseStarter({ variant: 'heroku-mysql' }))).toContain('Unknown variant')
  })
  test('v2 round-trips', () => {
    const setup = resolveSetup({ stack: 'TanStack-on-Bun', accounts: true, mobile: true })
    const file = starterFile(setup, 'abc1234', '2026-11-14')
    expect(file).toMatchObject({ version: 2, stack: 'TanStack-on-Bun', deploy: 'docker' })
    expect(parseStarter(JSON.parse(JSON.stringify(file))).setup).toEqual(setup)
  })
  test('add-ons are recorded in the file own version', () => {
    expect(withAddOn(parseStarter({ variant: 'cloudflare-d1' }), 'better-auth')).toEqual({
      variant: 'cloudflare-d1',
      admin: true,
      auth: 'better-auth',
    })
    const v2 = starterFile(resolveSetup({ stack: 'TanStack-on-Cloudflare' }), 'abc', '2026-11-14')
    expect(withAddOn(parseStarter({ ...v2 }), 'better-auth')).toMatchObject({ version: 2, auth: 'better-auth' })
    expect(withAddOn(parseStarter({ ...v2 }), 'mobile')).toMatchObject({ mobile: true })
    expect(withAddOn(parseStarter({ ...v2 }), 'worker')).toMatchObject({ worker: true })
  })
})

describe('--variant (deprecated)', () => {
  const line = (variant: string) => {
    try {
      return variantDeprecation(variant)
    } catch (error) {
      return (error as Error).message
    }
  }
  test('each old variant names the --stack flags that replace it, or says it left', () => {
    expect(Object.fromEntries(OLD_VARIANTS.map((v) => [v, line(v)]))).toEqual({
      'cloudflare-d1': '--variant is deprecated: next time use --stack TanStack-on-Cloudflare.',
      'cloudflare-postgres': LEFT_THE_STARTER,
      'vercel-postgres': LEFT_THE_STARTER,
      'bun-sqlite': '--variant is deprecated: next time use --stack TanStack-on-Bun.',
      'cloudflare-static':
        "Static sites left the starter: use Astro, or EmDash for a site with a CMS, chosen per project (the starter's docs/STATIC-SITES.md).",
    })
  })
  test('the named flags give back the same setup', () => {
    for (const variant of ['cloudflare-d1', 'bun-sqlite']) {
      const old = setupFromVariant(variant)!
      const flags = Object.fromEntries(
        [...variantDeprecation(variant).matchAll(/--(stack) (\S+?)(?=[ .]|$)/g)].map((m) => [m[1], m[2]]),
      ) as {
        stack: string
      }
      expect(resolveSetup(flags)).toMatchObject({ stack: old.stack, deploy: old.deploy, db: old.db })
    }
  })
})
