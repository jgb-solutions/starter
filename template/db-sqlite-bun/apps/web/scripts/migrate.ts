/**
 * Applies pending migrations to the SQLite file (DATABASE_PATH, or data/app.sqlite) without starting
 * the server. The server does the same at start, so this is only for a database the server isn't
 * using yet (a restored backup, a copy for testing).
 *   bun run db:migrate
 */
import { openDatabase } from '../src/db/index'

const path = process.env.DATABASE_PATH ?? 'data/app.sqlite'
openDatabase(path, process.env.MIGRATIONS_DIR ?? 'drizzle').$client.close()
console.log(`migrations applied to ${path}`)
