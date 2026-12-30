import { describe, expect, spyOn, test } from 'bun:test'
import { existsSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { inspect } from 'node:util'
import type { SQLQueryBindings } from 'bun:sqlite'
import { eq, fillPlaceholders, getTableColumns, sql } from 'drizzle-orm'
import { addItem, LATEST_COUNT, listItems, prepareItemQueries } from '@/server/services/items'
import { openDatabase, schema } from './index'
import { closeDatabase, WAL_SIZE_LIMIT } from './sqlite-settings'

describe('database', () => {
  test('a database file gets the shared settings: WAL, NORMAL sync, busy wait, WAL size limit, foreign keys', () => {
    const dir = mkdtempSync(join(tmpdir(), 'db-settings-'))
    try {
      const db = openDatabase(join(dir, 'app.sqlite'), 'drizzle')
      const pragma = (name: string) => Object.values(db.$client.query(`PRAGMA ${name}`).get() as Record<string, unknown>)[0]
      expect(pragma('journal_mode')).toBe('wal')
      expect(pragma('synchronous')).toBe(1) // NORMAL
      expect(pragma('busy_timeout')).toBe(5000)
      expect(pragma('journal_size_limit')).toBe(WAL_SIZE_LIMIT)
      expect(pragma('foreign_keys')).toBe(1)
      // PRAGMA optimize, then close (the WAL file itself may stay: macOS's system SQLite keeps it).
      closeDatabase(db.$client)
      expect(() => db.$client.query('SELECT 1').get()).toThrow()
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })

  test('migrations apply to a fresh in-memory database, and the example service reads and writes it', async () => {
    const db = openDatabase(':memory:', 'drizzle')
    expect(await listItems(db)).toEqual({ total: 0, latest: [] })
    const { id } = await addItem(db, { name: 'First' })
    expect(await listItems(db)).toEqual({ total: 1, latest: [{ id, name: 'First' }] })
  })

  test('a failed query says why, never the values it was asked with', async () => {
    const db = openDatabase(':memory:', 'drizzle')
    const ask = async () => db.all(sql`select json_extract('{}', ${'maria@example.com'})`)
    const failed = await ask().catch((error: unknown) => inspect(error))
    expect(failed).toContain('JSON path')
    expect(failed).not.toContain('maria')
  })

  test('the item counter follows every insert and delete', async () => {
    const db = openDatabase(':memory:', 'drizzle')
    await addItem(db, { name: 'One' })
    const two = await addItem(db, { name: 'Two' })
    await addItem(db, { name: 'Three' })
    expect((await listItems(db)).total).toBe(3)
    await db.delete(schema.items).where(eq(schema.items.id, two.id))
    expect((await listItems(db)).total).toBe(2)
    // Any write path counts, not only the service: the triggers live in the database.
    db.$client.run("INSERT INTO items (name) VALUES ('Raw')")
    db.$client.run('DELETE FROM items')
    expect((await listItems(db)).total).toBe(0)
  })

  test('the hot queries are prepared once per connection, not rebuilt per request', async () => {
    const db = openDatabase(':memory:', 'drizzle')
    await listItems(db)
    await addItem(db, { name: 'First' })
    const prepare = spyOn(db.$client, 'prepare')
    for (let i = 0; i < 3; i++) {
      await listItems(db)
      await addItem(db, { name: `Item ${i}` })
    }
    expect(prepare).not.toHaveBeenCalled()
    prepare.mockRestore()
  })

  // A column with $defaultFn or $onUpdateFn is filled when .prepare() builds the statement, not when it
  // runs, so a prepared write would store the first call's value forever. Defaults
  // of written tables are SQL (created_at's `(unixepoch())`), which SQLite fills per row; a JS one must
  // be passed to the prepared statement as a sql.placeholder value instead.
  test('no column a prepared statement writes has a JS-side default', () => {
    for (const [name, column] of Object.entries(getTableColumns(schema.items))) {
      expect({ name, defaultFn: column.defaultFn, onUpdateFn: column.onUpdateFn }).toEqual({
        name,
        defaultFn: undefined,
        onUpdateFn: undefined,
      })
    }
  })

  // The service's own SQL (the `sqlite-d1` skill): add a check like these for every request-path query.
  test('the latest items come straight from the primary key, with no sort step', () => {
    const db = openDatabase(':memory:', 'drizzle')
    // `SCAN items` walks the rowid backwards and stops after a few rows; a sort (USE TEMP B-TREE)
    // would read them all first. A filtered query on a big table must show SEARCH instead.
    expect(plan(db, prepareItemQueries(db).latest, { limit: LATEST_COUNT })).not.toContain('USE TEMP B-TREE')
  })

  test('the item total is one primary-key lookup, not a count', () => {
    const db = openDatabase(':memory:', 'drizzle')
    expect(plan(db, prepareItemQueries(db).counter, { name: 'items' })).toMatch(/^SEARCH counters USING INDEX \S+ \(name=\?\)$/)
  })
})

test('opens a database in a folder that does not exist yet (a fresh checkout, an SPA build)', () => {
  const root = mkdtempSync(join(tmpdir(), 'db-open-'))
  try {
    const db = openDatabase(join(root, 'data', 'nested', 'app.sqlite'), 'drizzle')
    expect(existsSync(join(root, 'data', 'nested', 'app.sqlite'))).toBe(true)
    db.$client.close()
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

/** The plan of a prepared statement's exact SQL, with its placeholders filled in. */
function plan(
  db: ReturnType<typeof openDatabase>,
  statement: { getQuery(): { sql: string; params: unknown[] } },
  values: Record<string, unknown>,
) {
  const { sql, params } = statement.getQuery()
  const rows = db.$client
    .query<{ detail: string }, SQLQueryBindings[]>(`EXPLAIN QUERY PLAN ${sql}`)
    .all(...bindings(fillPlaceholders(params, values)))
  return rows.map((row) => row.detail).join(' | ')
}

/** Drizzle's params, checked into what bun:sqlite can bind. */
function bindings(params: unknown[]): SQLQueryBindings[] {
  return params.map((value) => {
    if (isBinding(value)) return value
    throw new Error(`can't bind a ${typeof value}`)
  })
}

function isBinding(value: unknown): value is SQLQueryBindings {
  return (
    value === null ||
    typeof value === 'string' ||
    typeof value === 'number' ||
    typeof value === 'bigint' ||
    typeof value === 'boolean' ||
    value instanceof Uint8Array
  )
}
