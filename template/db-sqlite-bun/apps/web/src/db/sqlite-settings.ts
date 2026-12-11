import type { Database } from 'bun:sqlite'

/**
 * The most a WAL file keeps on disk after a checkpoint resets it (64 MB). Without a limit the file
 * stays at its largest size ever (one app's WAL reached 285 MB). Checkpoints, SQLite's own and
 * Litestream's, are unchanged: only the leftover file shrinks.
 */
export const WAL_SIZE_LIMIT = 64 * 1024 * 1024

/**
 * The settings every connection to the app's database gets, the same in every app (sqlite.org/pragma.html,
 * litestream.io/tips):
 * - busy_timeout first: a writer waits up to 5 s for the lock (Litestream takes it briefly to
 *   checkpoint) instead of failing at once, and switching to WAL below waits too;
 * - WAL: pages read while a job writes;
 * - synchronous = NORMAL: with WAL, fsync only at checkpoints, about 3x faster commits. It can't
 *   corrupt the file; a power cut can lose the last commits, which Litestream's copy covers anyway.
 *   Bun's SQLite on Linux would otherwise use FULL (macOS's system SQLite is already NORMAL);
 * - journal_size_limit: the WAL file shrinks back after a checkpoint (WAL_SIZE_LIMIT);
 * - foreign_keys: SQLite leaves them off on each new connection.
 */
export function applyWalSettings(db: Database, walSizeLimit = WAL_SIZE_LIMIT): void {
  db.run('PRAGMA busy_timeout = 5000')
  db.run('PRAGMA journal_mode = WAL')
  db.run('PRAGMA synchronous = NORMAL')
  db.run(`PRAGMA journal_size_limit = ${Math.max(0, Math.floor(walSizeLimit))}`)
  db.run('PRAGMA foreign_keys = ON')
}

/**
 * For a connection the server keeps open, once the schema is in place (after migrations): SQLite's
 * advice for long-lived connections is `optimize=0x10002` at open (it may analyze every table, with a
 * work limit, so the query planner has statistics), then `optimize` again before closing.
 */
export function optimizeOnOpen(db: Database): void {
  db.run('PRAGMA optimize = 0x10002')
}

/** Closes a connection the SQLite way: `PRAGMA optimize` (cheap, only what changed), then close, which checkpoints the WAL. */
export function closeDatabase(db: Database): void {
  try {
    db.run('PRAGMA optimize')
  } finally {
    db.close()
  }
}
