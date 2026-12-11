/**
 * Sign-in in the Expo app, for projects with both the app and accounts: the same accounts as the
 * website, through @jgb-solutions/kit's createMobileAuth (kit/auth/expo) and the bearer plugin the
 * accounts add-on already turns on. add-mobile runs it when the project has accounts, add-admin when
 * it has the app, so either order gives the same project.
 *
 * "Continue with Google" comes with the app's own Android module (modules/google-credential, ported
 * from a real app), shown only in builds that have it. Left out on purpose:
 * passkeys in the app, which need its signing first (associated domains and assetlinks).
 */
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { dirname, join, relative, resolve } from 'node:path'
import { fromCatalog } from './catalog'

const ROOT = resolve(import.meta.dir, '../..')
const OVERLAY = join(ROOT, 'template/mobile-accounts')

/** The SDK's expo-secure-store (`bunx expo install --fix` lines it up after install). */
export const SECURE_STORE_VERSION = '~58.0.3'
/** randomUUID for kit's randomId: Hermes has no global crypto (src/lib/auth.ts). */
export const CRYPTO_VERSION = '~58.0.9'

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((entry) => {
    const full = join(dir, entry)
    return statSync(full).isDirectory() ? walk(full) : [full]
  })
}

const readJson = (file: string) => JSON.parse(readFileSync(file, 'utf8'))
const writeJson = (file: string, data: unknown) => writeFileSync(file, JSON.stringify(data, null, 2) + '\n')

function patch(target: string, rel: string, change: (text: string) => string | null, warnings: string[], what: string) {
  const file = join(target, rel)
  if (!existsSync(file)) {
    warnings.push(`${what}: ${rel} not found, do it by hand.`)
    return
  }
  const text = readFileSync(file, 'utf8')
  const next = change(text)
  if (next === null)
    warnings.push(`${what}: ${rel} doesn't look like the template's, do it by hand (compare with template/mobile-accounts).`)
  else if (next !== text) writeFileSync(file, next)
}

/** True when the project has both halves: the Expo app and the accounts add-on. */
export function hasMobileAndAccounts(target: string): boolean {
  return existsSync(join(target, 'apps/mobile/package.json')) && existsSync(join(target, 'packages/core/src/auth-user.ts'))
}

/** Adds the app's sign-in. Safe to run twice: files already there are kept, patches already made are skipped. */
export function addMobileAccounts(target: string, opts: { kitVersion: string; warnings: string[] }) {
  const { warnings } = opts
  if (existsSync(join(target, 'apps/mobile/src/lib/auth.ts'))) return
  const slug = readJson(join(target, 'package.json')).name as string
  const scheme = slug.replace(/[^a-z0-9]/g, '')

  // 1. The overlay: lib/auth*.ts, the sign-in, sign-up and account screens, and their components.
  for (const file of walk(OVERLAY)) {
    const rel = relative(OVERLAY, file)
    const dest = join(target, rel)
    if (existsSync(dest)) {
      warnings.push(`${rel} already exists: kept yours, compare with template/mobile-accounts/${rel}.`)
      continue
    }
    mkdirSync(dirname(dest), { recursive: true })
    if (/\.(ts|tsx|md)$/.test(rel))
      writeFileSync(dest, readFileSync(file, 'utf8').replaceAll('__APP_SLUG__', slug).replaceAll('__APP_SCHEME__', scheme))
    else cpSync(file, dest)
  }

  // 2. The RPC client sends the session's token.
  patch(
    target,
    'apps/mobile/src/lib/rpc.ts',
    (t) => {
      if (t.includes('authHeaders')) return t
      const call = 'createRpcClient({ origin: API_URL })'
      if (!t.includes(call)) return null
      return t
        .replace("import { createRpcClient } from '@", "import { authHeaders } from './auth-headers'\nimport { createRpcClient } from '@")
        .replace(
          `export const rpc = ${call}`,
          "/** Every call carries the signed-in session's token (lib/auth.ts), none when signed out. */\nexport const rpc = createRpcClient({ origin: API_URL, headers: authHeaders })",
        )
    },
    warnings,
    'Mobile RPC client (session token)',
  )

  // 3. The saved session comes back on launch.
  patch(
    target,
    'apps/mobile/src/app/_layout.tsx',
    (t) => {
      if (t.includes('auth.restore()')) return t
      const fn = 'export default function RootLayout() {\n'
      if (!t.includes(fn)) return null
      return t
        .replace(
          "import { queryClient } from '@/lib/rpc'",
          "import { useEffect } from 'react'\nimport { auth } from '@/lib/auth'\nimport { queryClient } from '@/lib/rpc'",
        )
        .replace(
          fn,
          `${fn}  // The session saved in secure storage, checked with the server (account.me) once per launch.\n  useEffect(() => {\n    void auth.restore()\n  }, [])\n\n`,
        )
    },
    warnings,
    'Mobile layout (restore the session)',
  )

  // 4. The home screen's header leads to sign-in or the account.
  patch(
    target,
    'apps/mobile/src/app/index.tsx',
    (t) => {
      if (t.includes('AccountButton')) return t
      const screen = '<Stack.Screen options={{ title: SITE.name }} />'
      if (!t.includes(screen)) return null
      return t
        .replace(screen, '<Stack.Screen options={{ title: SITE.name, headerRight: () => <AccountButton /> }} />')
        .replace(
          "import { API_URL, orpc } from '@/lib/rpc'",
          "import { AccountButton } from '@/components/AccountButton'\nimport { API_URL, orpc } from '@/lib/rpc'",
        )
    },
    warnings,
    'Mobile home (account button)',
  )

  // 5. Dependencies, the unit tests, and Expo's config plugin for secure storage.
  const pkgFile = join(target, 'apps/mobile/package.json')
  const pkg = readJson(pkgFile)
  const sorted = (deps: Record<string, string>) => Object.fromEntries(Object.entries(deps).sort(([a], [b]) => a.localeCompare(b)))
  pkg.dependencies = sorted({
    ...pkg.dependencies,
    '@jgb-solutions/kit': fromCatalog(target, '@jgb-solutions/kit', opts.kitVersion),
    'expo-crypto': CRYPTO_VERSION,
    'expo-secure-store': SECURE_STORE_VERSION,
  })
  pkg.devDependencies = sorted({ ...pkg.devDependencies, 'bun-types': 'catalog:' })
  pkg.scripts = { ...pkg.scripts, test: 'bun test' }
  writeJson(pkgFile, pkg)

  patch(
    target,
    'apps/mobile/app.json',
    (t) => {
      const app = JSON.parse(t) as { expo: { plugins?: unknown[] } }
      const plugins = app.expo.plugins ?? []
      if (plugins.includes('expo-secure-store')) return t
      // Inserted as text, so the file keeps the template's formatting (JSON.stringify spreads the
      // plugins' options over many lines, which the project's format check then rejects).
      const list = /("plugins": \[\n)(\s*)/.exec(t)
      if (list) return t.replace(list[0], `${list[1]}${list[2]}"expo-secure-store",\n${list[2]}`)
      app.expo.plugins = [...plugins, 'expo-secure-store']
      return JSON.stringify(app, null, 2) + '\n'
    },
    warnings,
    'Mobile app.json (expo-secure-store)',
  )

  // 6. The web OAuth client's ID for "Continue with Google" (modules/google-credential).
  patch(
    target,
    'apps/mobile/.env.example',
    (t) =>
      t.includes('EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID')
        ? t
        : `${t.trimEnd()}\n\n# "Continue with Google" on Android: the website's web OAuth client ID (the server's GOOGLE_CLIENT_ID).\n# Empty: the button isn't shown. apps/mobile/README.md, "Continue with Google".\nEXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID=\n`,
    warnings,
    'Mobile .env.example (Google client ID)',
  )

  // 7. The app's README says how sign-in works.
  patch(
    target,
    'apps/mobile/README.md',
    (t) =>
      t.includes('## Accounts') ? t : `${t.trimEnd()}\n\n${readFileSync(join(ROOT, 'template/mobile-accounts.md'), 'utf8').trim()}\n`,
    warnings,
    'Mobile README (accounts)',
  )
}
