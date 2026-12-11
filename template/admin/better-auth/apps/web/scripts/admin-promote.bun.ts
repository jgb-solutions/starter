/**
 * Makes an existing account an admin: the first admin, or any later one. Run it yourself, in your own
 * terminal: sign up on the site first, then
 *
 *   bun run admin:promote <username>                                   # data/app.sqlite (development)
 *   bun scripts/admin-promote.ts <username> --sqlite /data/app.sqlite  # production, inside the container
 *
 * It adds `admin` to the account's roles in the app's SQLite file (DATABASE_PATH, or --sqlite). The
 * role reaches pages within 5 minutes (the session cookie's cache), or at once after signing in again.
 * The E2E tests make their admin with it too (e2e/auth-helpers.ts).
 */
import { Database } from 'bun:sqlite'
import { existsSync } from 'node:fs'
import { parseArgs } from 'node:util'
import { usernameProblem } from '@jgb-solutions/kit/auth/rules'

const { values, positionals } = parseArgs({
  args: Bun.argv.slice(2),
  allowPositionals: true,
  options: { sqlite: { type: 'string' } },
})
const username = (positionals[0] ?? '').trim().toLowerCase()
if (positionals.length !== 1 || usernameProblem(username)) {
  console.error('Usage: bun run admin:promote <username> [--sqlite <path>] (the username of an existing account).')
  process.exit(1)
}
const path = values.sqlite ?? process.env.DATABASE_PATH ?? 'data/app.sqlite'
if (!existsSync(path)) {
  console.error(`No database at ${path}. Pass --sqlite <path> (in the container: /data/app.sqlite).`)
  process.exit(1)
}

const db = new Database(path)
try {
  db.exec('PRAGMA busy_timeout = 5000')
  const row = db.query<{ id: string; role: string | null }, [string]>('SELECT id, role FROM user WHERE username = ?').get(username)
  if (!row) {
    console.error(`No account with the username "${username}". Sign up on the site first.`)
    process.exit(1)
  }
  const roles = new Set(
    (row.role ?? '')
      .split(',')
      .map((role) => role.trim())
      .filter(Boolean),
  )
  if (roles.has('admin')) {
    console.log(`${username} is already an admin.`)
  } else {
    roles.add('admin')
    db.query<unknown, [string, string]>('UPDATE user SET role = ? WHERE id = ?').run([...roles].join(','), row.id)
    console.log(`${username} is now an admin. Sign in again (or wait 5 minutes) to open /admin.`)
  }
} finally {
  db.close()
}
