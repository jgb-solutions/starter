/**
 * Makes an existing account an admin: the first admin, or any later one. Run it yourself, in your own
 * terminal (`bunx cf auth login` first): sign up on the site, then
 *
 *   bun run admin:promote <username> --remote     # the production D1 database
 *   bun run admin:promote <username> --local      # the local one (`bun run dev`)
 *
 * It adds `admin` to the account's roles, through `cf d1 raw` with bound parameters: what's typed never
 * becomes SQL text (the username is also checked against the username rule). The role reaches pages
 * within 5 minutes (the session cookie's cache), or at once after signing in again. The E2E tests make
 * their admin with it too (e2e/env.ts: `--local --persist-to .cloudflare/e2e`). cf runs on Node, through
 * its shebang (docs/CLOUDFLARE.md, "Why cf runs on Node").
 */
import { spawnSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseArgs } from 'node:util'
import { usernameProblem } from '@jgb-solutions/kit/auth/rules'
import { D1_ID } from '../cloudflare.config'

const { values, positionals } = parseArgs({
  args: process.argv.slice(2),
  allowPositionals: true,
  options: { remote: { type: 'boolean' }, local: { type: 'boolean' }, 'persist-to': { type: 'string' } },
})
const username = (positionals[0] ?? '').trim().toLowerCase()
if (positionals.length !== 1 || usernameProblem(username) || values.remote === values.local) {
  console.error('Usage: bun run admin:promote <username> --remote|--local [--persist-to <dir>] (the username of an existing account).')
  process.exit(1)
}

// The project's own cf (Node APIs here: on Cloudflare this folder has bun:test's types only).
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
if (!cf) {
  console.error('cf is not installed: run `bun install` at the repo root.')
  process.exit(1)
}
const cfBin: string = cf
const target = values.remote ? [] : ['--local', ...(values['persist-to'] ? ['--persist-to', values['persist-to']] : [])]

type Answer = { success?: boolean; results?: { columns?: string[]; rows?: unknown[][] } }[]

/** One statement with bound parameters; its rows. */
function d1(sql: string, params: string[]): unknown[][] {
  const result = spawnSync(cfBin, ['d1', 'raw', D1_ID, ...target, '--sql', sql, ...params.flatMap((p) => ['--params', p])], {
    encoding: 'utf8',
    env: realNodeEnv,
  })
  if (result.status !== 0) {
    console.error(result.stderr || result.stdout)
    process.exit(1)
  }
  const answer = JSON.parse(result.stdout) as Answer
  return answer[0]?.results?.rows ?? []
}

const found = d1('SELECT role FROM user WHERE username = ?', [username])
if (found.length === 0) {
  console.error(`No account with the username "${username}". Sign up on the site first.`)
  process.exit(1)
}
const roles = String(found[0]?.[0] ?? '')
  .split(',')
  .map((role) => role.trim())
  .filter(Boolean)
if (roles.includes('admin')) {
  console.log(`${username} is already an admin.`)
} else {
  // Known role names only (letters), so a stray value in the column can't grow the list.
  const next = [...roles.filter((role) => /^[a-z_]+$/.test(role)), 'admin'].join(',')
  d1('UPDATE user SET role = ? WHERE username = ?', [next, username])
  console.log(`${username} is now an admin. Sign in again (or wait 5 minutes) to open /admin.`)
}
