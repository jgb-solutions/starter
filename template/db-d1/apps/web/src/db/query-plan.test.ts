/// <reference types="bun-types/sqlite" />
// bun:sqlite's types for this test only: the Worker code around it can't use Bun's runtime.
import { Database, type SQLQueryBindings } from 'bun:sqlite'
import { expect, test } from 'bun:test'
import { readdirSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { fillPlaceholders, getTableColumns } from 'drizzle-orm'
import { drizzle } from 'drizzle-orm/d1'
import { LATEST_COUNT, prepareItemQueries } from '@/server/services/items'
import * as schema from './schema'

/**
 * Query plans for the SQL this app sends to D1 (the `sqlite-d1` skill). D1 runs SQLite, so a
 * bun:sqlite database built from the same migrations plans each query the way D1 does, with no
 * Worker or network. Add a check here for every request-path query on a table that can grow: a
 * filtered query must show SEARCH, never `SCAN <table>`, and nothing may sort a whole table.
 */

/** A D1 statement that can be prepared but never run: running it fails loudly. */
class SqlOnlyStatement implements D1PreparedStatement {
  bind(): D1PreparedStatement {
    return this
  }
  first(): Promise<never> {
    return Promise.reject(new Error('SqlOnlyD1 builds SQL only; run queries against a real D1 database'))
  }
  run(): Promise<never> {
    return this.first()
  }
  all(): Promise<never> {
    return this.first()
  }
  raw(): Promise<never> {
    return this.first()
  }
}

/** A D1 binding that only builds and prepares SQL: running a query fails loudly. */
class SqlOnlyD1 implements D1Database {
  prepare(): D1PreparedStatement {
    return new SqlOnlyStatement()
  }
  batch<T>(): Promise<D1Result<T>[]> {
    return Promise.reject(new Error('SqlOnlyD1 builds SQL only'))
  }
  exec(): Promise<D1ExecResult> {
    return Promise.reject(new Error('SqlOnlyD1 builds SQL only'))
  }
  withSession(): D1DatabaseSession {
    throw new Error('SqlOnlyD1 builds SQL only')
  }
  dump(): Promise<ArrayBuffer> {
    return Promise.reject(new Error('SqlOnlyD1 builds SQL only'))
  }
}

const queries = prepareItemQueries(drizzle(new SqlOnlyD1(), { schema }))

/** A fresh SQLite database with every migration in drizzle/, as D1 has them. */
function migrated() {
  const sqlite = new Database(':memory:')
  const folder = fileURLToPath(new URL('../../drizzle/', import.meta.url))
  for (const file of readdirSync(folder)
    .filter((name) => name.endsWith('.sql'))
    .sort()) {
    for (const statement of readFileSync(folder + file, 'utf8').split('--> statement-breakpoint')) {
      if (statement.trim()) sqlite.run(statement)
    }
  }
  return sqlite
}

/** The plan of a prepared statement's exact SQL, with its placeholders filled in. */
function plan(sqlite: Database, statement: { getQuery(): { sql: string; params: unknown[] } }, values: Record<string, unknown>) {
  const { sql, params } = statement.getQuery()
  const rows = sqlite
    .query<{ detail: string }, SQLQueryBindings[]>(`EXPLAIN QUERY PLAN ${sql}`)
    .all(...fillPlaceholders(params, values).map(binding))
  return rows.map((row) => row.detail).join(' | ')
}

function binding(value: unknown): SQLQueryBindings {
  if (
    value === null ||
    typeof value === 'string' ||
    typeof value === 'number' ||
    typeof value === 'bigint' ||
    typeof value === 'boolean' ||
    value instanceof Uint8Array
  )
    return value
  throw new Error(`can't bind a ${typeof value}`)
}

test('the latest items come straight from the primary key, with no sort step', () => {
  const sqlite = migrated()
  // `SCAN items` walks the rowid backwards and stops after a few rows; a sort (USE TEMP B-TREE)
  // would read them all first.
  expect(plan(sqlite, queries.latest, { limit: LATEST_COUNT })).not.toContain('USE TEMP B-TREE')
  sqlite.close()
})

test('the item total is one primary-key lookup, not a count', () => {
  const sqlite = migrated()
  expect(plan(sqlite, queries.counter, { name: 'items' })).toMatch(/^SEARCH counters USING INDEX \S+ \(name=\?\)$/)
  sqlite.close()
})

test("the migrations' triggers keep the item counter right on every insert and delete", () => {
  const sqlite = migrated()
  const total = () => sqlite.query<{ value: number }, []>("SELECT value FROM counters WHERE name = 'items'").get()?.value
  expect(total()).toBe(0)
  for (const name of ['One', 'Two', 'Three']) sqlite.run('INSERT INTO items (name) VALUES (?)', [name])
  expect(total()).toBe(3)
  sqlite.run("DELETE FROM items WHERE name = 'Two'")
  expect(total()).toBe(2)
  sqlite.run('DELETE FROM items')
  expect(total()).toBe(0)
  sqlite.close()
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
