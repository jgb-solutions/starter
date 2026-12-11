/**
 * Applies the Drizzle migrations (drizzle/) to the D1 database, with the id from cloudflare.config.ts,
 * so the id is written in one place. Extra arguments go to cf:
 *   bun scripts/d1-migrate.ts                                        # the real database (Workers Builds' deploy command)
 *   bun scripts/d1-migrate.ts --local                                # local dev data (.cloudflare/state)
 *   bun scripts/d1-migrate.ts --local --persist-to .cloudflare/e2e   # the E2E run's own data
 *
 * cf runs on Node (its shebang): it loads cloudflare.config.ts through Node's module hooks, which Bun
 * doesn't have yet (docs/CLOUDFLARE.md, "Why cf runs on Node"). Node APIs here: on Cloudflare this
 * folder has bun:test's types only.
 */
import { spawnSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { D1_ID } from '../cloudflare.config'

// Under `bun --bun` (Playwright), PATH starts with a `node` that is really Bun: cf needs the real Node.
const realNodeEnv = {
  ...process.env,
  PATH: (process.env.PATH ?? '')
    .split(':')
    .filter((dir) => !/[/\\]bun-node-/.test(dir))
    .join(':'),
}
const here = fileURLToPath(new URL('.', import.meta.url))
const cf = [join(here, '../node_modules/.bin/cf'), join(here, '../../../node_modules/.bin/cf')].find((bin) => existsSync(bin))
if (!cf) throw new Error('cf is not installed: run `bun install` at the repo root.')

const result = spawnSync(cf, ['d1', 'migrations', 'apply', D1_ID, '--dir', 'drizzle', ...process.argv.slice(2)], {
  stdio: 'inherit',
  env: realNodeEnv,
})
process.exit(result.status ?? 1)
