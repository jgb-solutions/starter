#!/usr/bin/env bun
/**
 * Adds the Expo mobile app (apps/mobile) to a project created from this template.
 *
 *   bun scripts/add-mobile.ts <project-folder> [--bundle-id solutions.jgb.app] [--no-install]
 *
 * It also aligns the website's React version with the one the Expo SDK needs: both apps share one
 * node_modules, and two React versions in one install break at runtime.
 */
import { spawnSync } from 'node:child_process'
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { basename, dirname, join, relative, resolve } from 'node:path'
import { parseArgs } from 'node:util'
import { escapeFor } from './lib/escape'
import { KIT_VERSION } from './add-admin'
import { addMobileAccounts, hasMobileAndAccounts } from './lib/mobile-accounts'
import { readStarter, withAddOn } from './lib/stacks'
import { rulesPath } from './lib/rules'

const ROOT = resolve(import.meta.dir, '..')
const MOBILE = join(ROOT, 'template/mobile')
const TEXT_FILE = /\.(ts|tsx|js|json|md)$|^\.gitignore$|^\.env\.example$/

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((entry) => {
    const full = join(dir, entry)
    return statSync(full).isDirectory() ? walk(full) : [full]
  })
}

/**
 * The Sentry packages the website lists at its own SDK's version, once the project has an app.
 * @sentry/react-native brings an older Sentry (10 against the website's 11); without these, Bun can
 * hoist the app's copy to the root and the website's build mixes both (seen in one app, over its
 * error-chunk budget). knip is told they're deliberate (WEB_SENTRY_PINS in knip.json).
 */
export const WEB_SENTRY_PINS = ['@sentry/browser', '@sentry/core', '@sentry/react']

/** The website's dependencies with WEB_SENTRY_PINS at the version of its Sentry SDK, sorted. */
export function pinWebSentry(dependencies: Record<string, string>): Record<string, string> {
  const version = dependencies['@sentry/tanstackstart-react']
  if (!version) return dependencies
  const pinned = { ...dependencies, ...Object.fromEntries(WEB_SENTRY_PINS.map((name) => [name, version])) }
  return Object.fromEntries(Object.entries(pinned).sort(([a], [b]) => a.localeCompare(b)))
}

/** knip.json with the pinned Sentry packages marked as used on purpose in apps/web. */
type KnipConfig = { workspaces?: Record<string, { ignoreDependencies?: string[] }> }
export function ignorePinnedSentry<T extends KnipConfig>(knip: T): T {
  const web = knip.workspaces?.['apps/web']
  if (!web) return knip
  const ignored = web.ignoreDependencies ?? []
  const missing = WEB_SENTRY_PINS.filter((name) => !ignored.includes(name))
  if (!missing.length) return knip
  return { ...knip, workspaces: { ...knip.workspaces, 'apps/web': { ...web, ignoreDependencies: [...ignored, ...missing] } } }
}

const readJson = (file: string) => JSON.parse(readFileSync(file, 'utf8'))
const writeJson = (file: string, data: unknown) => writeFileSync(file, JSON.stringify(data, null, 2) + '\n')

export function addMobile(projectDir: string, opts: { bundleId?: string; install?: boolean; quiet?: boolean } = {}) {
  const target = resolve(projectDir)
  const starterFile = join(target, '.starter.json')
  const starter = readStarter(target)
  if (existsSync(join(target, 'apps/mobile'))) throw new Error('apps/mobile already exists.')
  if (!starter.setup)
    throw new Error('A static site (cloudflare-static) has no server for an app to call. Start from one of the two stacks instead.')

  const slug = readJson(join(target, 'package.json')).name as string
  const site = readFileSync(join(target, 'packages/core/src/site.ts'), 'utf8')
  // site.ts holds the name as a string literal, in either quote style (Prettier picks one), possibly escaped.
  const quoted = site.match(/name:\s*(['"])((?:\\.|(?!\1).)*)\1/)
  const name = quoted ? quoted[2].replace(/\\(.)/g, '$1') : slug
  // App IDs are tied to the company's domain, jgb.solutions. They can't change once published.
  const bundleId = opts.bundleId ?? `solutions.jgb.${slug.replace(/[^a-z0-9]/g, '')}`

  // 1. Copy the app, filling in the project's names.
  const sources = [MOBILE]
  for (const [source, file] of sources.flatMap((dir) => walk(dir).map((f) => [dir, f] as const))) {
    const rel = relative(source, file)
    const dest = join(target, rel)
    mkdirSync(dirname(dest), { recursive: true })
    if (TEXT_FILE.test(basename(rel))) {
      writeFileSync(
        dest,
        readFileSync(file, 'utf8')
          .replaceAll('__APP_NAME__', escapeFor(rel, name))
          .replaceAll('__APP_SLUG__', slug)
          .replaceAll('__APP_SCHEME__', slug.replace(/[^a-z0-9]/g, ''))
          .replaceAll('__BUNDLE_ID__', bundleId),
      )
    } else cpSync(file, dest)
  }

  // 2. One React version for both apps: the one this Expo SDK needs.
  const mobilePkg = readJson(join(target, 'apps/mobile/package.json'))
  const webPkgFile = join(target, 'apps/web/package.json')
  const webPkg = readJson(webPkgFile)
  const react = mobilePkg.dependencies.react as string
  const previous = webPkg.dependencies.react
  webPkg.dependencies.react = react
  webPkg.dependencies['react-dom'] = react
  if (webPkg.devDependencies?.['@types/react']) webPkg.devDependencies['@types/react'] = mobilePkg.devDependencies['@types/react']
  webPkg.dependencies = pinWebSentry(webPkg.dependencies)
  writeJson(webPkgFile, webPkg)

  // 3. Root script and template record.
  const rootPkgFile = join(target, 'package.json')
  const rootPkg = readJson(rootPkgFile)
  rootPkg.scripts['dev:mobile'] = 'bun --cwd apps/mobile start'
  // One @tanstack/query-core for the whole project. React Query pins its exact version, while
  // @orpc/tanstack-query accepts a range; when a newer core is out, Bun installs two copies and
  // their QueryClient types no longer match ("Property '#private' … refers to a different member").
  const reactQuery = mobilePkg.dependencies['@tanstack/react-query'] as string | undefined
  if (reactQuery) rootPkg.overrides = { ...rootPkg.overrides, '@tanstack/query-core': reactQuery }
  writeJson(rootPkgFile, rootPkg)
  writeJson(starterFile, withAddOn(readStarter(target), 'mobile'))

  // 4. Project rules: the app is set up now.
  const rulesFile = rulesPath(target)
  if (existsSync(rulesFile)) {
    const rules = readFileSync(rulesFile, 'utf8')
    writeFileSync(
      rulesFile,
      rules.replace(
        /^- Mobile app: not set up\..*$/m,
        "- Mobile app: `apps/mobile` (Expo), added with the starter's `scripts/add-mobile.ts`. How it works: `apps/mobile/README.md`.",
      ),
    )
  }

  // 5. bun fmt (which reads .prettierignore): ignore Expo's generated and native folders.
  const ignoreFile = join(target, '.prettierignore')
  const ignore = existsSync(ignoreFile) ? readFileSync(ignoreFile, 'utf8') : ''
  if (!ignore.includes('apps/mobile/ios/'))
    writeFileSync(ignoreFile, ignore + 'apps/mobile/expo-env.d.ts\napps/mobile/ios/\napps/mobile/android/\n')

  // 6. knip runs from the root and finds every workspace; the Expo app keeps out of it (Expo's lint
  // covers it), and the website's pinned Sentry packages count as used (WEB_SENTRY_PINS).
  const knipFile = join(target, 'knip.json')
  if (existsSync(knipFile)) {
    const knip = ignorePinnedSentry(readJson(knipFile))
    const ignored = (knip.ignoreWorkspaces ?? []) as string[]
    writeJson(knipFile, ignored.includes('apps/mobile') ? knip : { ...knip, ignoreWorkspaces: [...ignored, 'apps/mobile'] })
    spawnSync('bun', ['fmt', 'knip.json'], { cwd: target, stdio: 'ignore' })
  }

  // 7. Projects with accounts: the app signs in to them (scripts/lib/mobile-accounts.ts).
  const warnings: string[] = []
  if (hasMobileAndAccounts(target)) addMobileAccounts(target, { kitVersion: KIT_VERSION, warnings })

  if (opts.install !== false) {
    spawnSync('bun', ['install'], { cwd: target, stdio: opts.quiet ? 'ignore' : 'inherit' })
    // Lines every Expo package up with the installed SDK, in case the template's pins drifted.
    spawnSync('bunx', ['expo', 'install', '--fix'], { cwd: join(target, 'apps/mobile'), stdio: opts.quiet ? 'ignore' : 'inherit' })
  }

  if (opts.quiet) {
    if (warnings.length) throw new Error(warnings.join('\n'))
    return
  }
  for (const warning of warnings) console.log(`  ! ${warning}`)
  console.log(`\nAdded apps/mobile to ${name} (bundle id ${bundleId}).`)
  if (previous !== react) console.log(`The website's React went from ${previous} to ${react} to match Expo. Run the web checks again.`)
  console.log('Start it with: bun run dev:mobile')
}

if (import.meta.main) {
  const { values, positionals } = parseArgs({
    args: Bun.argv.slice(2),
    allowPositionals: true,
    options: { 'bundle-id': { type: 'string' }, 'no-install': { type: 'boolean' }, help: { type: 'boolean', short: 'h' } },
  })
  if (values.help || positionals.length !== 1) {
    console.log('Usage: bun scripts/add-mobile.ts <project-folder> [--bundle-id solutions.jgb.app] [--no-install]')
    process.exit(values.help ? 0 : 1)
  }
  try {
    addMobile(positionals[0], { bundleId: values['bundle-id'], install: !values['no-install'] })
  } catch (error) {
    console.error(error instanceof Error ? error.message : error)
    process.exit(1)
  }
}
