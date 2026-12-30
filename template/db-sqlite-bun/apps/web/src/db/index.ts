import { Database } from 'bun:sqlite'
import { withoutValues } from '@jgb-solutions/kit/db'
import { drizzle } from 'drizzle-orm/bun-sqlite'
import { migrate } from 'drizzle-orm/bun-sqlite/migrator'
import { mkdirSync } from 'node:fs'
import { dirname } from 'node:path'
import { appMetrics, metricsOn } from '@/platform/app-metrics'
import { onShutdown } from '@/platform/shutdown'
import * as schema from './schema'
import { applyWalSettings, closeDatabase, optimizeOnOpen } from './sqlite-settings'

/**
 * Server-only database handle: one SQLite file through bun:sqlite (DATABASE_PATH; `data/app.sqlite`
 * in dev). On your own server it's a bind mount under /srv/apps/<app>/data, streamed to object storage by
 * Litestream (docker-compose.yml). Pending migrations are applied when the server starts.
 *
 * SQLite has one writer at a time: keep hot paths to a few indexed queries, put several writes in
 * one transaction (`db.transaction`), and don't write a row per page view (see the README).
 */
export function openDatabase(path: string, migrationsFolder: string) {
  // SQLite creates the file but not its folder. The server opens the database at start
  // (src/platform/startup.ts), also while a build prerenders pages in a fresh checkout, where
  // `data/` doesn't exist yet.
  if (path !== ':memory:' && !path.startsWith('file:')) mkdirSync(dirname(path), { recursive: true })
  const sqlite = new Database(path, { create: true })
  // WAL, busy_timeout, synchronous = NORMAL, the WAL size limit and foreign keys: the same in every app.
  applyWalSettings(sqlite)
  // In production: every statement timed, slow ones logged with their plan, file sizes reported
  // (src/platform/metrics.ts, served on METRICS_PORT).
  if (metricsOn) appMetrics.instrumentSqlite(sqlite, { db: 'app', path })
  // A failed query's error says why, never the values it was asked with: it can end up in a log or an answer.
  const db = withoutValues(drizzle(sqlite, { schema }))
  migrate(db, { migrationsFolder })
  optimizeOnOpen(sqlite)
  return db
}

export type Db = ReturnType<typeof openDatabase>

let db: Db | undefined

export async function getDb(): Promise<Db> {
  // The image ships the migrations in /app/drizzle (MIGRATIONS_DIR); in dev they're ./drizzle.
  if (!db) {
    db = openDatabase(process.env.DATABASE_PATH ?? 'data/app.sqlite', process.env.MIGRATIONS_DIR ?? 'drizzle')
    // A stopping container runs PRAGMA optimize and closes the file, which checkpoints the WAL
    // (src/platform/shutdown.ts).
    const opened = db
    onShutdown('database', () => closeDatabase(opened.$client))
  }
  return db
}

export { schema }
