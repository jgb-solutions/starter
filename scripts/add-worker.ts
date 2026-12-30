#!/usr/bin/env bun
/**
 * Adds the Worker to a TanStack-on-Bun project (docs/PLAN-STACKS.md, section 5): the app's typed
 * oRPC proxy to Cloudflare. Its services through the Worker's bindings (KV as the example; R2, Queues,
 * AI Gateway… when the app needs them), and every call to an outside source, which never leaves from
 * our server's IP.
 *
 *   bun scripts/add-worker.ts <project-folder> [--no-install]
 *
 * It copies apps/worker (the Worker), packages/core/src/worker (the contract with `ping` and `kv`, and the
 * typed client) and apps/web/src/server/worker.ts (the server-only client, from WORKER_URL and
 * WORKER_SECRET), adds the CI job that deploys the Worker on main, and updates the project's
 * knip.json, .env.example, AGENTS.md, README and .starter.json.
 */
import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { dirname, join, relative, resolve } from 'node:path'
import { parseArgs } from 'node:util'
import { readStarter, Refusal, withAddOn } from './lib/stacks'
import { rulesPath } from './lib/rules'

const ROOT = resolve(import.meta.dir, '..')
const SOURCE = join(ROOT, 'template/worker')

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((entry) => {
    const full = join(dir, entry)
    return statSync(full).isDirectory() ? walk(full) : [full]
  })
}

const readJson = (file: string) => JSON.parse(readFileSync(file, 'utf8'))
const writeJson = (file: string, data: unknown) => writeFileSync(file, JSON.stringify(data, null, 2) + '\n')

/** The CI job, appended to the project's workflow (jobs is its last key). */
export const CI_JOB = `
  # The Worker (apps/worker/README.md), from the starter's add-worker.ts. On main, after
  # the checks and the browser tests passed, and only when the Worker or its contract changed. Skipped with a notice until the repo
  # has the secret CLOUDFLARE_API_TOKEN (Workers Scripts: Edit) and the variable CLOUDFLARE_ACCOUNT_ID
  # (set both with gh secret set / gh variable set). The Worker's own WORKER_SECRET stays in
  # Cloudflare. Deploys only from main's latest run, so an older run never replaces a newer Worker.
  worker:
    needs: [check, e2e]
    if: github.event_name == 'push' && github.ref == 'refs/heads/main'
    runs-on: ubuntu-latest
    # A 60-minute safety net: a wait for a runner slot counts against it. The deploy step has the real limit.
    timeout-minutes: 60
    env:
      CLOUDFLARE_API_TOKEN: \${{ secrets.CLOUDFLARE_API_TOKEN }}
      CLOUDFLARE_ACCOUNT_ID: \${{ vars.CLOUDFLARE_ACCOUNT_ID }}
    steps:
      - uses: actions/checkout@v4
        with:
          fetch-depth: 0
      - name: Should it deploy?
        id: ready
        env:
          BEFORE: \${{ github.event.before }}
        run: |
          go=true
          if [ -z "$CLOUDFLARE_API_TOKEN" ] || [ -z "$CLOUDFLARE_ACCOUNT_ID" ]; then
            echo "::notice::CLOUDFLARE_API_TOKEN or CLOUDFLARE_ACCOUNT_ID isn't set: the Worker was not deployed."
            go=false
          elif git diff --quiet "$BEFORE" "$GITHUB_SHA" -- apps/worker packages/core/src/worker 2>/dev/null; then
            echo "The Worker didn't change: nothing to deploy."
            go=false
          elif [ "$(git ls-remote origin refs/heads/main | cut -f1)" != "$GITHUB_SHA" ]; then
            echo "::notice::main has moved on: its own run deploys the Worker, not this one."
            go=false
          fi
          echo "go=$go" >> "$GITHUB_OUTPUT"
      - uses: oven-sh/setup-bun@v2
        if: steps.ready.outputs.go == 'true'
      # cf loads cloudflare.config.ts through Node's module hooks (Node 26, .nvmrc), which Bun lacks.
      - uses: actions/setup-node@v4
        if: steps.ready.outputs.go == 'true'
        with:
          node-version-file: .nvmrc
      - run: bun ci
        if: steps.ready.outputs.go == 'true'
      - run: bun run deploy
        if: steps.ready.outputs.go == 'true'
        timeout-minutes: 5
        working-directory: apps/worker
`

const ENV_LINES = `
# The Worker (apps/worker/README.md): the app's proxy to Cloudflare, for its services and every call to a third-party source.
# Its workers.dev address, and the key it checks (the same value as the Worker's WORKER_SECRET).
WORKER_URL=
WORKER_SECRET=
`

const RULE =
  "- **Third-party data and Cloudflare's services go through the Worker** (`apps/worker`, the app's typed oRPC proxy to Cloudflare; `apps/worker/README.md`). Every call the server, jobs and scripts make to an outside source, and every use of a Cloudflare service (KV, R2, Queues, AI Gateway… through the Worker's bindings), is a procedure in `packages/core/src/worker/`, called through `workerClient()` (`apps/web/src/server/worker.ts`). Never `fetch` a third-party URL from the app itself, and never give the app its own Cloudflare API token."

/** Rewrites the "add the Worker" rule in AGENTS.md, or adds it after the settings line. */
export function withWorkerRule(rules: string): string {
  const existing = /^- \*\*Third-party data[^\n]*$/m
  if (existing.test(rules)) return rules.replace(existing, RULE)
  const settings = /^- \*\*Settings:\*\*[^\n]*$/m.exec(rules)
  if (!settings) return `${rules.trimEnd()}\n${RULE}\n`
  const end = settings.index + settings[0].length
  return `${rules.slice(0, end)}\n${RULE}${rules.slice(end)}`
}

export function addWorker(projectDir: string, opts: { install?: boolean; quiet?: boolean } = {}) {
  const target = resolve(projectDir)
  const starter = readStarter(target)
  const { setup } = starter
  if (!setup) throw new Refusal('A static site has no server to call the Worker.')
  if (setup.stack === 'TanStack-on-Cloudflare')
    throw new Refusal(
      "TanStack-on-Cloudflare apps already run on Cloudflare, so they never need the Worker: fetch from the app's own server.",
    )
  if (existsSync(join(target, 'apps/worker'))) throw new Refusal('apps/worker already exists: this project has the Worker.')
  // Older projects may call it apps/upstream (UPSTREAM_URL, UPSTREAM_SECRET) and keep that name.
  if (existsSync(join(target, 'apps/upstream')))
    throw new Refusal(
      'apps/upstream already exists (the Worker\'s earlier name): keep it. If it is the old untyped proxy (a host or route allowlist with a shared-secret header), convert it by hand to the contract in the starter\'s template/worker (apps/worker/README.md, "Adding a source"), one procedure per source call, keeping its deployed URL and key.',
    )

  const slug = readJson(join(target, 'package.json')).name as string
  const today = new Date().toISOString().slice(0, 10)

  // 1. The Worker, the contract and client, and the app's server-only client.
  const files = walk(SOURCE).map((file) => ({ file, rel: relative(SOURCE, file) }))
  const clash = files.filter(({ rel }) => existsSync(join(target, rel))).map(({ rel }) => rel)
  if (clash.length) throw new Refusal(`These files already exist, so nothing was changed: ${clash.join(', ')}.`)
  const written: string[] = []
  for (const { file, rel } of files) {
    const dest = join(target, rel)
    mkdirSync(dirname(dest), { recursive: true })
    writeFileSync(dest, readFileSync(file, 'utf8').replaceAll('__APP_SLUG__', slug).replaceAll('__TODAY__', today))
    written.push(rel)
  }

  // 2. knip: the Worker's config files are entries (knip's Vite plugin finds vite.config.ts; cf reads
  //    cloudflare.config.ts, which knip doesn't know), and cf is a tool package scripts run.
  const knipFile = join(target, 'knip.json')
  if (existsSync(knipFile)) {
    const knip = readJson(knipFile)
    knip.workspaces = { ...knip.workspaces, 'apps/worker': { entry: ['src/index.ts', 'cloudflare.config.ts'] } }
    writeJson(knipFile, knip)
    written.push('knip.json')
  }

  // The app's client checks its settings with Zod: the web app depends on it directly.
  const webPkgFile = join(target, 'apps/web/package.json')
  const webPkg = readJson(webPkgFile)
  if (!webPkg.dependencies?.zod) {
    webPkg.dependencies = { ...webPkg.dependencies, zod: 'catalog:' }
    writeJson(webPkgFile, webPkg)
    written.push('apps/web/package.json')
  }

  // 3. The app's settings.
  const envFile = join(target, 'apps/web/.env.example')
  const env = existsSync(envFile) ? readFileSync(envFile, 'utf8') : ''
  if (!env.includes('WORKER_URL=')) writeFileSync(envFile, `${env.trimEnd()}\n${ENV_LINES}`)

  // 4. CI deploys the Worker on main.
  const ciFile = join(target, '.github/workflows/ci.yml')
  if (existsSync(ciFile)) {
    const ci = readFileSync(ciFile, 'utf8')
    if (!/^ {2}worker:/m.test(ci)) writeFileSync(ciFile, `${ci.trimEnd()}\n${CI_JOB}`)
  }

  // 5. Project rules and docs.
  const rulesFile = rulesPath(target)
  if (existsSync(rulesFile)) writeFileSync(rulesFile, withWorkerRule(readFileSync(rulesFile, 'utf8')))
  const readmeFile = join(target, 'apps/web/README.md')
  if (existsSync(readmeFile)) {
    const readme = readFileSync(readmeFile, 'utf8')
    writeFileSync(
      readmeFile,
      readme.replace(
        /^Public data from other services never goes out from the server's IP\.[^\n]*$/m,
        "Public data from other services never goes out from the server's IP: every such call goes through the Worker (`apps/worker`, the app's typed proxy to Cloudflare, with procedures in `packages/core/src/worker/`), and so does every use of a Cloudflare service. Setting it up, adding a service or a source, and deploying: `apps/worker/README.md`.",
      ),
    )
  }
  writeJson(join(target, '.starter.json'), withAddOn(readStarter(target), 'worker'))

  if (opts.install !== false) {
    spawnSync('bun', ['install'], { cwd: target, stdio: opts.quiet ? 'ignore' : 'inherit' })
    spawnSync('bun', ['fmt', ...written], { cwd: target, stdio: 'ignore' })
  }

  if (opts.quiet) return
  console.log(`\nAdded the Worker (apps/worker, ${slug}-worker): this app's proxy to Cloudflare, with ping and the kv example.`)
  console.log(
    'Cloudflare services go in one folder each (packages/core/src/worker/<service>, apps/worker/src/<service>); add a binding only when the app uses it.',
  )
  console.log('\nNext steps (apps/worker/README.md):')
  console.log(`  1. CI's deploy access (the token needs Workers Scripts: Edit):`)
  console.log(`       gh secret set CLOUDFLARE_API_TOKEN --repo <owner>/${slug}`)
  console.log(`       gh variable set CLOUDFLARE_ACCOUNT_ID --body <account-id> --repo <owner>/${slug}`)
  console.log(`  2. The key and the app's settings (the same random key on the Worker and in the app's environment):`)
  console.log(`       bunx cf workers secrets update WORKER_SECRET --worker ${slug}-worker`)
  console.log(`       then set WORKER_SECRET and WORKER_URL=https://${slug}-worker.<account>.workers.dev in the app's environment`)
  console.log('  The next push to main that touches apps/worker deploys it.')
}

if (import.meta.main) {
  const { values, positionals } = parseArgs({
    args: Bun.argv.slice(2),
    allowPositionals: true,
    options: { 'no-install': { type: 'boolean' }, help: { type: 'boolean', short: 'h' } },
  })
  if (values.help || positionals.length !== 1) {
    console.log('Usage: bun scripts/add-worker.ts <project-folder> [--no-install]')
    process.exit(values.help ? 0 : 1)
  }
  try {
    addWorker(positionals[0], { install: !values['no-install'] })
  } catch (error) {
    console.error(error instanceof Error ? error.message : error)
    process.exit(1)
  }
}
