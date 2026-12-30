#!/usr/bin/env bun
/**
 * Adds accounts and an admin panel to a project created from this template, with Better Auth (the
 * only provider since 2026-11-22; Clerk left the starter): users in the app's own SQLite database
 * (D1 or bun:sqlite), our own screens, roles, /admin, and the RPC router's `context.user` (cookie or
 * Bearer token).
 *
 *   bun scripts/add-admin.ts <project-folder> [--no-install]
 *
 * How it works: template/admin/better-auth/docs/ADMIN.md.
 */
import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { dirname, join, relative, resolve } from 'node:path'
import { parseArgs } from 'node:util'
import { randomBytes } from 'node:crypto'
import { addMobileAccounts, hasMobileAndAccounts } from './lib/mobile-accounts'
import { authFlag, readStarter, Refusal, type Setup, withAddOn } from './lib/stacks'
import { fromCatalog } from './lib/catalog'
import { rulesPath } from './lib/rules'

const ROOT = resolve(import.meta.dir, '..')
const ADMIN = join(ROOT, 'template/admin')
/** Both stacks come with SQLite; only a static site (no server) can't have accounts. */
export const adminSupported = (setup: Setup | null): boolean => setup !== null

const BETTER_AUTH_VERSION = '1.7.29'
/** The browser half of passkeys (@better-auth/passkey 1.7.22 is built on 13.x). */
const SIMPLEWEBAUTHN_BROWSER_VERSION = '13.3.0'
/**
 * @jgb-solutions/kit: Better Auth's standard setup (kit/auth), the same in every app. Workspaces take
 * it from the root catalog; this is the version added there when a project's catalog lacks it.
 */
const JOSE_VERSION = '6.2.19'
export const KIT_VERSION = '0.9.0-beta.36'
/** kit/auth runs on it, and asks for this exact version (an optional peer dependency of the kit). Server only. */
const EFFECT_VERSION = '4.2.2'

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((entry) => {
    const full = join(dir, entry)
    return statSync(full).isDirectory() ? walk(full) : [full]
  })
}

const readJson = (file: string) => JSON.parse(readFileSync(file, 'utf8'))
const writeJson = (file: string, data: unknown) => writeFileSync(file, JSON.stringify(data, null, 2) + '\n')

/** Edits a file in place; `change` returns the new text, or null when the file doesn't look as expected. */
function patch(file: string, change: (text: string) => string | null, warnings: string[], what: string) {
  if (!existsSync(file)) {
    warnings.push(`${what}: ${file} not found, do it by hand.`)
    return
  }
  const text = readFileSync(file, 'utf8')
  const next = change(text)
  if (next === null) warnings.push(`${what}: ${relative(process.cwd(), file)} doesn't look like the template's, do it by hand.`)
  else if (next !== text) writeFileSync(file, next)
}

/**
 * The privacy page (routes/{-$locale}/privacy.tsx) gets the "Accounts" section in the page's language:
 * the words are in packages/core/src/accounts-privacy.ts (one per language). Returns null when the
 * file doesn't look like the template's; unchanged when it is already patched.
 */
export function addAccountsPrivacy(text: string, slug: string): string | null {
  if (text.includes('ACCOUNTS_PRIVACY')) return text
  const end = text.lastIndexOf('</article>')
  const siteImport = "import { SITE } from '@" + slug + "/core/site'\n"
  const importLine = "import { i18nOf, useT } from '@/lib/i18n'\n"
  const hook = '  const t = useT()\n'
  if (end === -1 || !text.includes(siteImport) || !text.includes(importLine) || !text.includes(hook)) return null
  const section =
    '        <h2 className="text-xl font-bold pt-4">{ACCOUNTS_PRIVACY[locale].heading}</h2>\n' +
    '        <p>{ACCOUNTS_PRIVACY[locale].text}</p>\n'
  return (
    text
      .slice(0, end)
      .replace(siteImport, `import { ACCOUNTS_PRIVACY } from '@${slug}/core/accounts-privacy'\n${siteImport}`)
      .replace(importLine, "import { i18nOf, useI18n } from '@/lib/i18n'\n")
      .replace(hook, '  const { t, locale } = useI18n()\n')
      .replace(/\s*$/, '\n') +
    section +
    '      ' +
    text.slice(end)
  )
}

const RULES_SECTION = `
## Accounts and the admin panel

Added with the starter's \`add-admin.ts\`: Better Auth through \`@jgb-solutions/kit\`'s standard preset (username or email with a password, passkeys, and Google when its keys are set), users in this app's database, roles, and \`/admin\`. How it works, settings before deploying, adding roles and admin pages: \`docs/ADMIN.md\`.

- Every admin call checks both locks on the server, never only in the page: Cloudflare Access's token and the role read fresh (server functions in \`src/server/admin.ts\`, \`requireAdmin\` for RPC). A new admin server function takes \`.middleware([adminCall])\` and starts with \`requireAdmin()\`.
- Admin pages are browser-only (\`ssr: false\`): load server functions inside \`loader\`, put admin-only components in \`src/components/admin/\` (check:bundle keeps them out of visitors' files), and give each page \`errorComponent: AdminError\`.
- Pages call the account server functions (\`src/server/account.ts\`); don't add Better Auth's browser client.
- RPC procedures for a signed-in person use \`requireUser\` or \`requireAdmin\` (\`src/server/rpc/auth.ts\`): \`context.user\` is the caller, from the site's cookie or the app's Bearer token. Their answers are per person: POST only (\`POST_ONLY\`), never cached.
- Sign-in is @jgb-solutions/kit's standard Better Auth setup (\`standardAuthOptions\` in \`src/server/auth/auth.ts\`). Settings live in the environment: \`BETTER_AUTH_SECRET\`, and \`SIGN_UP=off\` to close sign-up. No emails are sent (no confirmation, no reset link): a forgotten password is replaced by a passkey, or by an admin on \`/admin/users\`. The first admin signs up, then runs \`bun run admin:promote <username>\` (\`docs/ADMIN.md\`).
- Account and admin wording lives in the accounts catalogs (\`packages/core/src/messages/accounts/<language>.ts\`, English first, \`docs/I18N.md\`); error codes in \`packages/core/src/auth-text.ts\`. The pages are in every language (\`src/routes/{-$locale}/_accounts/\`).
- New admin pages go under \`src/routes/{-$locale}/_accounts/admin/\`, in \`ADMIN_NAV\` (a catalog key), and in \`SIGNED_IN\` in \`e2e/account-pages.spec.ts\`.
`

/**
 * The E2E admin's address for one project: its slug in the local part, so each project (and each of
 * the starter's CI variants, `check-<variant>`) gets its own user. The account lives in the E2E run's
 * own database; example.com never receives mail. The tests sign it up, then make it admin with
 * admin:promote (E2E_ADMIN in e2e/env.ts).
 */
export function e2eAdminEmail(slug: string): string {
  const name = slug
    .toLowerCase()
    .replace(/^@/, '')
    .replace(/\/.*$/, '')
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40)
  return `e2e-admin-${name || 'app'}@example.com`
}

type Patching = { target: string; web: string; warnings: string[] }

/** A secret for local development (never committed: .dev.vars and .env.local are git-ignored). */
const randomSecret = () => randomBytes(32).toString('base64')

/**
 * Better Auth's own steps: its tables in the project's schema, the E2E admin (signed up by the tests,
 * then made admin with admin:promote, in the E2E run's own database), and a local secret for `bun run dev`.
 */
function addBetterAuth({
  web,
  warnings,
  cloudflare,
  adminEmail,
  devSecret,
}: Patching & { cloudflare: boolean; adminEmail: string; devSecret: string }) {
  // No bundle-budget patch: every limit is 250 KB since 2026-12-04, well above the accounts
  // add-on's shell (121.58 KB measured 2026-11-22).
  patch(
    join(web, 'src/db/schema.ts'),
    (t) =>
      t.includes("'./auth-schema'")
        ? t
        : `${t.trimEnd()}\n\n// Better Auth's tables (users, sessions, accounts…): src/db/auth-schema.ts.\nexport * from './auth-schema'\n`,
    warnings,
    'Database schema (Better Auth tables)',
  )
  patch(
    join(web, 'e2e/env.ts'),
    (t) =>
      t.includes('E2E_ADMIN')
        ? t
        : `${t.trimEnd()}\n\n/**\n * The admin the E2E run signs up, then makes admin with admin:promote (the same script the maintainer runs),\n * in the run's own database.\n */\nexport const E2E_ADMIN = {\n  username: 'e2e.admin',\n  email: '${adminEmail}',\n  password: 'e2e-admin-password-1234',\n  promote: ${JSON.stringify(cloudflare ? ['--local', '--persist-to', '.cloudflare/e2e'] : ['--sqlite', '.e2e/test.sqlite']).replaceAll('"', "'")},\n}\n`,
    warnings,
    'E2E admin',
  )
  // The E2E server marks itself (E2E=1: a stand-in secret, no rate limits). On Cloudflare the Worker
  // reads its own vars, set in the E2E branch of cloudflare.config.ts; on Bun, Playwright's server
  // environment already has it.
  if (cloudflare)
    patch(
      join(web, 'cloudflare.config.ts'),
      (t) => {
        if (t.includes("E2E: e2e ? bindings.text('1')")) return t
        const marker = '        CF_VERSION_METADATA: bindings.versionMetadata(),\n'
        if (!t.includes(marker)) return null
        return t.replace(
          marker,
          `${marker}        // The E2E server marks itself: a stand-in auth secret, no rate limits.\n        E2E: e2e ? bindings.text('1') : undefined,\n`,
        )
      },
      warnings,
      'cloudflare.config.ts (E2E var)',
    )
  // The first lock, Cloudflare Access: /admin's page loads answer 404 without its token, and test
  // servers trust a throwaway key pair (e2e/cf-access.ts).
  patch(
    join(web, 'src/server.ts'),
    (t) => {
      if (t.includes('adminNotFound')) return t
      const fetched = 'const response = await handler.fetch(request, { context: { nonce } })'
      const marker = "from './server/private-pages'\n"
      if (!t.includes(fetched) || !t.includes(marker)) return null
      return t
        .replace(marker, `${marker}import { adminNotFound } from './server/auth/admin-refusal-page'\n`)
        .replace(fetched, 'const response = (await adminNotFound(request)) ?? (await handler.fetch(request, { context: { nonce } }))')
    },
    warnings,
    'src/server.ts (404 for /admin without Cloudflare Access)',
  )
  patch(
    join(web, 'playwright.config.ts'),
    (t) => {
      if (t.includes('e2eAccessServerEnv')) return t
      const env = / {4}env: \{/.exec(t)
      const marker = "from './e2e/env'\n"
      if (!env || !t.includes(marker)) return null
      return t
        .replace(marker, `${marker}import { e2eAccessServerEnv } from './e2e/cf-access'\n`)
        .replace(env[0], `${env[0]}\n      ...e2eAccessServerEnv(),`)
    },
    warnings,
    'playwright.config.ts (Access test settings)',
  )
  if (cloudflare)
    patch(
      join(web, 'cloudflare.config.ts'),
      (t) => {
        if (t.includes('ACCESS_TEST_JWKS')) return t
        const marker = "        E2E: e2e ? bindings.text('1') : undefined,\n"
        if (!t.includes(marker)) return null
        const vars = ['TEAM_DOMAIN', 'AUD', 'JWKS']
          .map((name) => `        ACCESS_TEST_${name}: e2e ? bindings.text(process.env.ACCESS_TEST_${name} ?? '') : undefined,\n`)
          .join('')
        return t.replace(marker, `${marker}${vars}`)
      },
      warnings,
      'cloudflare.config.ts (Access test settings)',
    )
  const local = join(web, cloudflare ? '.dev.vars' : '.env.local')
  const existing = existsSync(local) ? readFileSync(local, 'utf8') : ''
  if (!existing.includes('BETTER_AUTH_SECRET=')) writeFileSync(local, `${existing}BETTER_AUTH_SECRET=${devSecret}\n`)
}

export function addAdmin(projectDir: string, opts: { install?: boolean; quiet?: boolean } = {}) {
  const target = resolve(projectDir)
  const starterFile = join(target, '.starter.json')
  if (!existsSync(starterFile)) throw new Error(`${target} wasn't created from the starter (no .starter.json).`)
  const starter = readStarter(target)
  if (starter.setup?.auth || existsSync(join(target, 'apps/web/src/server/account.ts')))
    throw new Error('This project already has accounts (src/server/account.ts).')
  if (!starter.setup) throw new Error("add-admin needs the project's stack in .starter.json (projects from the starter have it).")
  const setup = starter.setup
  const cloudflare = setup.stack === 'TanStack-on-Cloudflare'

  const slug = readJson(join(target, 'package.json')).name as string
  const web = join(target, 'apps/web')
  const warnings: string[] = []
  // Projects made before the switch to Bun's dev tools still test with Vitest: give them Vitest imports.
  const usesVitest = ['package.json', 'apps/web/package.json', 'packages/core/package.json'].some((f) =>
    existsSync(join(target, f)) ? readFileSync(join(target, f), 'utf8').includes('"vitest"') : false,
  )
  const forProject = (file: string, text: string) =>
    usesVitest && /\.test\.tsx?$/.test(file) ? text.replaceAll("from 'bun:test'", "from 'vitest'") : text

  // 1. Copy the shared files, then Better Auth's. Better Auth's schema (auth-schema.sqlite.ts) lands
  // as src/db/auth-schema.ts: SQLite is the only engine since Postgres left (2026-11-22).
  const dialect = 'sqlite'
  for (const layer of ['base', 'better-auth']) {
    const dir = join(ADMIN, layer)
    if (!existsSync(dir)) continue
    for (const file of walk(dir)) {
      let rel = relative(dir, file)
      rel = rel.replace(/auth-schema\.sqlite\.ts$/, 'auth-schema.ts')
      // One file per stack: password hashing (argon2id with Bun.password on Bun, Better Auth's scrypt
      // on Workers) and admin:promote (the app's SQLite file on Bun, cf d1 raw on Workers).
      const perStack = /(password|admin-promote)\.(bun|cloudflare)\.ts$/.exec(rel)
      if (perStack) {
        if (perStack[2] !== (cloudflare ? 'cloudflare' : 'bun')) continue
        rel = rel.replace(perStack[0], `${perStack[1]}.ts`)
      }
      const dest = join(target, rel)
      if (existsSync(dest)) {
        warnings.push(`${relative(target, dest)} already exists: kept yours, compare with ${relative(ROOT, file)}.`)
        continue
      }
      mkdirSync(dirname(dest), { recursive: true })
      const text = readFileSync(file, 'utf8').replaceAll('__APP_SLUG__', slug).replaceAll('__AUTH_DB_PROVIDER__', dialect)
      writeFileSync(dest, forProject(dest, text))
    }
  }

  // 2. Dependencies.
  const webPkgFile = join(web, 'package.json')
  const webPkg = readJson(webPkgFile)
  const sorted = (deps: Record<string, string>) => Object.fromEntries(Object.entries(deps).sort(([a], [b]) => a.localeCompare(b)))
  webPkg.dependencies = sorted({
    ...webPkg.dependencies,
    'better-auth': BETTER_AUTH_VERSION,
    '@better-auth/drizzle-adapter': BETTER_AUTH_VERSION,
    '@better-auth/passkey': BETTER_AUTH_VERSION,
    '@simplewebauthn/browser': SIMPLEWEBAUTHN_BROWSER_VERSION,
    '@jgb-solutions/kit': fromCatalog(target, '@jgb-solutions/kit', KIT_VERSION),
    effect: EFFECT_VERSION,
  })
  // Signs the E2E and local test tokens (e2e/cf-access.ts), and the unit tests': the version kit uses.
  webPkg.devDependencies = sorted({ ...webPkg.devDependencies, jose: JOSE_VERSION })
  // The first admin (and any later one): the first admin signs up, then the maintainer runs admin:promote <username>.
  webPkg.scripts = { ...webPkg.scripts, 'admin:promote': 'bun scripts/admin-promote.ts' }
  writeJson(webPkgFile, webPkg)
  // packages/core's roles and rules come from kit/auth/rules (browser-safe, no dependencies).
  const corePkgFile = join(target, 'packages/core/package.json')
  const corePkg = readJson(corePkgFile)
  corePkg.dependencies = sorted({ ...corePkg.dependencies, '@jgb-solutions/kit': fromCatalog(target, '@jgb-solutions/kit', KIT_VERSION) })
  writeJson(corePkgFile, corePkg)

  addBetterAuth({ target, web, warnings, cloudflare, adminEmail: e2eAdminEmail(slug), devSecret: randomSecret() })

  // 4. ForbiddenError for the admin server functions.
  patch(
    join(web, 'src/server/errors.ts'),
    (t) =>
      t.includes('class ForbiddenError')
        ? t
        : `${t.trimEnd()}\n\n/** The caller is not signed in, or may not do this. */\nexport class ForbiddenError extends Error {\n  constructor(message = 'You are not allowed to do this.') {\n    super(message)\n    this.name = 'ForbiddenError'\n  }\n}\n`,
    warnings,
    'Errors',
  )

  // 5b. The RPC router knows the caller (cookie or Bearer, src/server/rpc/auth.ts), and the app gets
  // `account.me`: a per-person answer, so POST only and never cached.
  patch(
    join(web, 'src/server/rpc/router.ts'),
    (t) => {
      if (t.includes('withUser')) return t
      const baseLine = 'const base = os.use(validationErrors).use(cdnCache)\n'
      const routerLine = 'export const router = base.router({\n'
      if (!t.includes(baseLine) || !t.includes(routerLine)) return null
      return t
        .replace(/^(import \{ ValidationError \} from '..\/errors'\n)/m, "$1import { requireUser, withUser } from './auth'\n")
        .replace(baseLine, 'const base = os.use(validationErrors).use(cdnCache).use(withUser)\n')
        .replace(
          routerLine,
          `${routerLine}  account: {\n    me: base.account.me.use(requireUser).handler(({ context }) => context.user),\n  },\n`,
        )
    },
    warnings,
    'RPC router (withUser, account.me)',
  )
  patch(
    join(target, 'packages/core/src/rpc/contract.ts'),
    (t) => {
      if (t.includes('AuthUserSchema')) return t
      const start = 'export const contract = {\n'
      if (!t.includes(start)) return null
      return t
        .replace(
          "import { oc } from '@orpc/contract'\n",
          "import { oc } from '@orpc/contract'\nimport { AuthUserSchema } from '../auth-user'\n",
        )
        .replace(
          start,
          `${start}  /** The signed-in caller (cookie or Bearer token); UNAUTHORIZED when signed out. */\n  account: {\n    me: oc.output(AuthUserSchema),\n  },\n`,
        )
    },
    warnings,
    'RPC contract (account.me)',
  )
  patch(
    join(target, 'packages/core/src/rpc/cache.test.ts'),
    (t) => {
      if (t.includes("'account.me'")) return t
      if (t.includes('const POST_ONLY: string[] = []'))
        return t.replace('const POST_ONLY: string[] = []', "const POST_ONLY: string[] = ['account.me']")
      return t.includes('const POST_ONLY = [') ? t.replace('const POST_ONLY = [', "const POST_ONLY = ['account.me', ") : null
    },
    warnings,
    'RPC cache list (account.me is POST only)',
  )

  // 5b. "You're signed in." / "Saved to your favorites." once sign-in finished what the visitor tried
  // (DoneToastGate: only a hash check on every page, the toast itself loads on demand).
  patch(
    join(web, 'src/routes/__root.tsx'),
    (t) => {
      if (t.includes('DoneToastGate')) return t
      if (!t.includes('        <Outlet />\n      </Layout>\n')) return null
      return t
        .replace(
          "import { Layout } from '@/components/Layout'\n",
          "import { DoneToastGate } from '@/components/DoneToastGate'\nimport { Layout } from '@/components/Layout'\n",
        )
        .replace(
          '        <Outlet />\n      </Layout>\n',
          '        <Outlet />\n      </Layout>\n      {/* The confirmation once sign-in finished what the visitor tried. */}\n      <DoneToastGate />\n',
        )
    },
    warnings,
    'DoneToastGate in __root.tsx',
  )

  // 6. The privacy policy says what accounts store, in every language.
  patch(
    join(web, 'src/routes/{-$locale}/privacy.tsx'),
    (t) => addAccountsPrivacy(t, slug),
    warnings,
    'Privacy policy (add an "Accounts" section)',
  )

  // 7. Project rules and the template record.
  patch(
    rulesPath(target),
    (t) => {
      const rules = t.replace(/^- Accounts and admin panel: not set up\b.*\n/m, '')
      return rules.includes('## Accounts and the admin panel') ? rules : `${rules.trimEnd()}\n${RULES_SECTION}`
    },
    warnings,
    'AGENTS.md',
  )
  writeJson(starterFile, withAddOn(starter, 'better-auth'))

  // The Expo app, if the project has it, signs in to these accounts too (scripts/lib/mobile-accounts.ts).
  if (hasMobileAndAccounts(target)) addMobileAccounts(target, { kitVersion: KIT_VERSION, warnings })

  if (opts.install !== false) {
    const run = (args: string[], cwd: string) => spawnSync('bun', args, { cwd, stdio: opts.quiet ? 'ignore' : 'inherit' })
    run(['install'], target)
    // Better Auth's tables become a migration next to the project's own.
    run(['run', 'db:generate', '--name', 'auth'], web)
    if (webPkg.scripts['cf-typegen']) run(['run', 'cf-typegen'], web)
    // A build regenerates src/routeTree.gen.ts with the new pages (typecheck and knip read it).
    run(['run', 'build'], web)
    run(['run', 'format'], target)
  }

  if (opts.quiet) {
    if (warnings.length) throw new Error(warnings.join('\n'))
    return
  }
  console.log(`\nAdded accounts and /admin to ${slug}.`)
  for (const warning of warnings) console.log(`  ! ${warning}`)
  console.log(
    'Next: read docs/ADMIN.md: set BETTER_AUTH_SECRET in production, sign up on the site, then run `bun run admin:promote <your username>` in apps/web.',
  )
}

if (import.meta.main) {
  const { values, positionals } = parseArgs({
    args: Bun.argv.slice(2),
    allowPositionals: true,
    options: { auth: { type: 'string' }, 'no-install': { type: 'boolean' }, help: { type: 'boolean', short: 'h' } },
  })
  if (values.help || positionals.length !== 1) {
    console.log('Usage: bun scripts/add-admin.ts <project-folder> [--no-install]')
    process.exit(values.help ? 0 : 1)
  }
  try {
    // --auth clerk is refused (Clerk left the starter); --auth better-auth still works, with a warning.
    const warning = values.auth === undefined ? null : authFlag(values.auth, 'add-admin.ts <folder>')
    if (warning) console.warn(warning)
    addAdmin(positionals[0], { install: !values['no-install'] })
  } catch (error) {
    console.error(error instanceof Refusal || error instanceof Error ? error.message : error)
    process.exit(1)
  }
}
