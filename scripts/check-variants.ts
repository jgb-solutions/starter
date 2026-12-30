#!/usr/bin/env bun
/**
 * Proves every stack still works: creates a throwaway project for each check (scripts/lib/checks.ts)
 * in a temp folder and runs the same checks a real project's CI runs (lint, format, unused code,
 * types, unit tests, build, browser tests), then again with each add-on on top.
 *
 *   bun scripts/check-variants.ts                     # every pull-request check
 *   bun scripts/check-variants.ts bun                 # one check (the old names still work)
 *   bun scripts/check-variants.ts --nightly           # the all-add-ons checks (main and nightly)
 *   bun scripts/check-variants.ts --skip-e2e          # without the browser tests
 *   bun scripts/check-variants.ts --skip-mobile       # without adding and checking the Expo app
 *   bun scripts/check-variants.ts --skip-admin        # without adding and checking accounts and /admin
 *   bun scripts/check-variants.ts --admin-only        # only the project with accounts and /admin (CI's second job)
 *   bun scripts/check-variants.ts bun --image-only    # only build the project's production image, run it and smoke-test it (needs Docker)
 *   bun scripts/check-variants.ts --skip-worker     # without adding and checking the Worker
 */
import { spawnSync } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { addAdmin, adminSupported } from './add-admin'
import { addMobile } from './add-mobile'
import { addWorker } from './add-worker'
import { createProject } from './create'
import { CHECKS, failureOutput, findCheck, NIGHTLY_CHECKS, PULL_REQUEST_CHECKS } from './lib/checks'
import { smokeImage } from './lib/image-smoke'
import { rulesPath } from './lib/rules'

const args = Bun.argv.slice(2)
const skipE2e = args.includes('--skip-e2e')
const skipMobile = args.includes('--skip-mobile')
const skipAdmin = args.includes('--skip-admin')
/** Only accounts and /admin on top of the new project: check.yml runs it beside a --skip-admin job, so the
 *  project's own checks, the Worker and the Expo app aren't run twice. */
const adminOnly = args.includes('--admin-only')
/** Only build the new project's image (TanStack-on-Bun), run it and smoke-test it (scripts/lib/image-smoke.ts), so a
 *  Dockerfile or server change is proven on the PR. */
const imageOnly = args.includes('--image-only')
if (adminOnly && skipAdmin) {
  console.error('--admin-only and --skip-admin together would check nothing.')
  process.exit(1)
}
const skipWorker = args.includes('--skip-worker')
const nightly = args.includes('--nightly')
const chosen = args.filter((a) => !a.startsWith('--'))
const found = chosen.map(findCheck)
const errors = found.flatMap((f) => ('error' in f ? [f.error] : []))
if (errors.length) {
  console.error(errors.join('\n'))
  process.exit(1)
}
for (const f of found) if ('warning' in f && f.warning) console.warn(f.warning)
/** Named checks, or every pull-request check (the all-add-ons ones with --nightly). */
const variants = chosen.length ? found.flatMap((f) => ('name' in f ? [f.name] : [])) : nightly ? NIGHTLY_CHECKS : PULL_REQUEST_CHECKS

/**
 * drizzle-kit on Bun (`bun --bun drizzle-kit generate`): it must run, and on a fresh project write no
 * migration, since the layers' migrations match their schema.
 */
const MIGRATIONS_MATCH = `
const files = () => [...new Bun.Glob('drizzle/**').scanSync('.')].sort().join('\\n')
const before = files()
await Bun.$\`bun run db:generate\`.quiet()
if (files() !== before) {
  console.error('db:generate wrote a new migration: the schema and its migrations differ')
  process.exit(1)
}`

const steps: [string, string[], string?][] = [
  ['tools on Bun', ['run', 'check:runtime']],
  // Bun's own check from the project's CI: no package twice in bun.lock where one version would do.
  ['lockfile deduped', ['dedupe', '--check']],
  ['migrations match the schema', ['-e', MIGRATIONS_MATCH], 'apps/web'],
  ['audit', ['run', 'audit']],
  ['lint', ['run', 'lint']],
  ['format', ['run', 'format:check']],
  ['unused code', ['run', 'check:unused']],
  ['types', ['run', 'typecheck']],
  ['unit tests', ['run', 'test']],
  ['build', ['run', 'build']],
  ['bundle budget', ['run', 'check:bundle'], 'apps/web'],
  ...(skipE2e ? [] : ([['browser tests', ['run', 'test:e2e'], 'apps/web']] as [string, string[], string][])),
]

const addOnSteps: [string, string[]][] = [
  ['lint', ['run', 'lint']],
  ['format', ['run', 'format:check']],
  ['unused code', ['run', 'check:unused']],
  ['types', ['run', 'typecheck']],
  ['unit tests', ['run', 'test']],
]

const failures: string[] = []
for (const variant of variants) {
  const dir = mkdtempSync(join(tmpdir(), `starter-${variant}-`))
  const target = join(dir, `check-${variant}`)
  console.log(`\n▶ ${variant}`)
  const { setup, worker: addsWorker, allAddOns } = CHECKS[variant]!
  try {
    // A name and description that need escaping in TypeScript and JSON (quotes, a backslash).
    createProject({ target, setup, name: `Check's "${variant}"`, description: `It's a \\ "check" of ${variant}.`, quiet: true })
    const leftover = spawnSync('grep', ['-rlE', '__(APP_[A-Z]+|STACK|TODAY)__|\\*\\*APP_[A-Z]+\\*\\*', '--exclude-dir=node_modules', '.'], {
      cwd: target,
      encoding: 'utf8',
    })
    if (leftover.stdout.trim()) {
      console.log(`  ✘ placeholders left in:\n${leftover.stdout}`)
      failures.push(`${variant}: placeholders`)
      continue
    }
    console.log('  ✓ placeholders filled')
    // TanStack's sub-skills stay nested under their top skill (sync-skills.ts): server-functions inside start-core.
    const skills = ['orpc', 'orpc-contract', 'tanstack-react-start', 'tanstack-start-core', 'tanstack-start-core/server-functions']
    const missing = skills.filter((skill) => !existsSync(join(target, '.claude/skills', skill, 'SKILL.md')))
    if (missing.length) {
      console.log(`  ✘ skills missing: ${missing.join(', ')}`)
      failures.push(`${variant}: skills`)
      continue
    }
    console.log('  ✓ skills in place')
    if (imageOnly) {
      if (setup.stack !== 'TanStack-on-Bun') {
        console.log('  ✘ --image-only: only TanStack-on-Bun has a Dockerfile')
        failures.push(`${variant}: image`)
        continue
      }
      const result = spawnSync(
        'docker',
        // --load: into the local Docker, so the smoke test below can run it (buildx's own builder keeps it otherwise).
        ['buildx', 'build', '--load', '--progress=plain', '--build-arg', 'GIT_SHA=check', '-t', `starter-check-${variant}`, '.'],
        {
          cwd: target,
          encoding: 'utf8',
        },
      )
      if (result.status !== 0) {
        console.log(`  ✘ image\n${failureOutput(result)}`)
        failures.push(`${variant}: image`)
        continue
      }
      console.log('  ✓ image builds')
      const smoke = await smokeImage(`starter-check-${variant}`, console.log)
      if (smoke.length) failures.push(...smoke.map((label) => `${variant}: image: ${label}`))
      continue
    }
    if (allAddOns) {
      // create.ts already added the add-ons; then every check runs once on the whole project, browser
      // tests included.
      const expected = [setup.mobile && 'apps/mobile', setup.worker && 'apps/worker', setup.auth && 'docs/ADMIN.md'].filter(
        (path): path is string => Boolean(path),
      )
      const missingAddOns = expected.filter((path) => !existsSync(join(target, path)))
      if (missingAddOns.length) {
        console.log(`  ✘ add-ons missing after create.ts: ${missingAddOns.join(', ')}`)
        failures.push(`${variant}: add-ons`)
        continue
      }
      console.log('  ✓ every add-on in place')
    }
    for (const [label, cmd, cwd] of adminOnly && !allAddOns ? [] : steps) {
      const result = spawnSync('bun', cmd, { cwd: join(target, cwd ?? ''), encoding: 'utf8', env: { ...process.env, CI: '1' } })
      if (result.status === 0) console.log(`  ✓ ${label}`)
      else {
        console.log(`  ✘ ${label}\n${failureOutput(result)}`)
        failures.push(`${variant}: ${label}`)
        break
      }
    }
    // The all-add-ons project is checked as it is: no add-ons on top.
    if (allAddOns) continue
    if (adminOnly && !adminSupported(setup)) {
      console.log('  ✘ --admin-only: this stack has no accounts add-on')
      failures.push(`${variant}: admin`)
    }
    if (!failures.some((f) => f.startsWith(`${variant}:`)) && !skipAdmin && adminSupported(setup)) {
      // Accounts and /admin on top: the same checks again, browser tests included.
      try {
        addAdmin(target, { quiet: true })
        if (readFileSync(rulesPath(target), 'utf8').includes('Accounts and admin panel: not set up'))
          throw new Error('AGENTS.md still says accounts are not set up')
        console.log('  ✓ admin (Better Auth): added')
      } catch (error) {
        console.log(`  ✘ admin: add-admin\n${error instanceof Error ? error.message : error}`)
        failures.push(`${variant}: admin`)
      }
      for (const [label, cmd, cwd] of failures.some((f) => f.startsWith(`${variant}:`)) ? [] : steps) {
        const result = spawnSync('bun', cmd, { cwd: join(target, cwd ?? ''), encoding: 'utf8', env: { ...process.env, CI: '1' } })
        if (result.status === 0) console.log(`  ✓ admin: ${label}`)
        else {
          console.log(`  ✘ admin: ${label}\n${failureOutput(result)}`)
          failures.push(`${variant}: admin ${label}`)
          break
        }
      }
    }
    if (!adminOnly && !failures.some((f) => f.startsWith(`${variant}:`)) && !skipWorker && addsWorker) {
      // The Worker on top: its contract, Worker and the app's client must pass the project's own checks.
      try {
        addWorker(target, { quiet: true })
        const ci = readFileSync(join(target, '.github/workflows/ci.yml'), 'utf8')
        if (!(Bun.YAML.parse(ci) as { jobs: Record<string, unknown> }).jobs.worker) throw new Error('ci.yml has no worker job')
        if (!readFileSync(rulesPath(target), 'utf8').includes("Third-party data and Cloudflare's services go through the Worker"))
          throw new Error('AGENTS.md still asks to add the Worker')
        console.log('  ✓ worker: added')
      } catch (error) {
        console.log(`  ✘ worker: add-worker\n${error instanceof Error ? error.message : error}`)
        failures.push(`${variant}: worker`)
      }
      for (const [label, cmd] of failures.some((f) => f.startsWith(`${variant}:`)) ? [] : addOnSteps) {
        const result = spawnSync('bun', cmd, { cwd: target, encoding: 'utf8', env: { ...process.env, CI: '1' } })
        if (result.status === 0) console.log(`  ✓ worker: ${label}`)
        else {
          console.log(`  ✘ worker: ${label}\n${failureOutput(result)}`)
          failures.push(`${variant}: worker ${label}`)
          break
        }
      }
    }
    if (!adminOnly && !failures.some((f) => f.startsWith(`${variant}:`)) && !skipMobile) {
      // The Expo app on top: it must typecheck and lint against the shared core and API client, and leave
      // the root checks (knip, bun fmt) passing.
      addMobile(target, { quiet: true })
      const appName = (JSON.parse(readFileSync(join(target, 'apps/mobile/app.json'), 'utf8')) as { expo: { name: string } }).expo.name
      const rulesLeft = readFileSync(rulesPath(target), 'utf8').includes('Mobile app: not set up')
      if (appName !== `Check's "${variant}"` || rulesLeft) {
        console.log(
          `  ✘ mobile: app name is ${JSON.stringify(appName)}${rulesLeft ? ', and AGENTS.md still says the app is not set up' : ''}`,
        )
        failures.push(`${variant}: mobile setup`)
        continue
      }
      console.log('  ✓ mobile: added')
      for (const [label, cmd] of [
        ['mobile: types', ['run', 'typecheck']],
        // Unit tests: the language (src/lib/i18n-core.test.ts) and, with accounts, the sign-in (auth-core.test.ts).
        ['mobile: unit tests', ['run', 'test']],
        ['mobile: lint', ['run', 'lint']],
        ['mobile: unused code', ['run', 'check:unused']],
        ['mobile: format', ['run', 'format:check']],
      ] as [string, string[]][]) {
        const result = spawnSync('bun', cmd, { cwd: target, encoding: 'utf8', env: { ...process.env, CI: '1' } })
        if (result.status === 0) console.log(`  ✓ ${label}`)
        else {
          console.log(`  ✘ ${label}\n${failureOutput(result)}`)
          failures.push(`${variant}: ${label}`)
          break
        }
      }
    }
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
}

if (failures.length) {
  console.log(`\nFailed:\n${failures.map((f) => `  ${f}`).join('\n')}`)
  process.exit(1)
}
console.log(`\nAll variants pass (${variants.join(', ')}).`)
