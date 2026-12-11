import { desc, eq, sql } from 'drizzle-orm'
import type { ItemList, NewItem } from '@__APP_SLUG__/core/items'
import type { getDb } from '@/db'
import * as schema from '@/db/schema'

type Db = Awaited<ReturnType<typeof getDb>>

/**
 * The example feature's server logic, in one place. Both doors call it: the website's server
 * functions (src/server/items.ts) and the RPC router for the mobile app (src/server/rpc/router.ts).
 */

/** How many items the home page lists. */
export const LATEST_COUNT = 5

/**
 * The feature's hot queries, each built once with `.prepare()` and `sql.placeholder()` instead of
 * per request: building a query through Drizzle costs more than SQLite takes to run a small indexed
 * one (the `sqlite-d1` skill). Exported so the query-plan test (src/db/*.test.ts) checks the exact
 * SQL each one sends.
 *
 * - TanStack-on-Bun: getDb() returns the one bun:sqlite connection, so these are prepared once per
 *   server process and reused by every request.
 * - TanStack-on-Cloudflare: getDb() wraps the D1 binding per request, so they are prepared per
 *   request. That saves nothing there and costs nothing (D1's prepare is local, with no round trip);
 *   the D1 round trip is most of a query's time anyway.
 */
export function prepareItemQueries(db: Db) {
  return {
    /** The newest items, walked backwards from the primary key with no sort step. */
    latest: db
      .select({ id: schema.items.id, name: schema.items.name })
      .from(schema.items)
      .orderBy(desc(schema.items.id))
      .limit(sql.placeholder('limit'))
      .prepare(),
    /**
     * A running total from the `counters` row the migrations' triggers keep up to date: one
     * primary-key lookup, where COUNT(*) would read every row (the `sqlite-d1` skill).
     */
    counter: db
      .select({ value: schema.counters.value })
      .from(schema.counters)
      .where(eq(schema.counters.name, sql.placeholder('name')))
      .prepare(),
    /** created_at is a SQL default, filled per row (see the db test on JS-side defaults). */
    insert: db
      .insert(schema.items)
      .values({ name: sql.placeholder('name') })
      .returning({ id: schema.items.id })
      .prepare(),
  }
}

type ItemQueries = ReturnType<typeof prepareItemQueries>

/** One set of prepared statements per database handle (see prepareItemQueries). */
const prepared = new WeakMap<Db, ItemQueries>()

function queries(db: Db): ItemQueries {
  let found = prepared.get(db)
  if (!found) {
    found = prepareItemQueries(db)
    prepared.set(db, found)
  }
  return found
}

// Placeholder values aren't typed by Drizzle, so each prepared statement is called only through
// a function below that takes typed arguments.

export async function listItems(db: Db): Promise<ItemList> {
  const q = queries(db)
  const [row] = await q.counter.all({ name: 'items' })
  return { total: row?.value ?? 0, latest: await q.latest.all({ limit: LATEST_COUNT }) }
}

/** Takes already-validated input: both doors validate with NewItemSchema before calling. */
export async function addItem(db: Db, item: NewItem): Promise<{ id: number }> {
  const [row] = await queries(db).insert.all({ name: item.name })
  if (!row) throw new Error('The insert returned no row')
  return row
}
