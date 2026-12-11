---
name: sqlite-d1
description: How to write, check and migrate SQLite queries in our apps (Cloudflare D1 or bun:sqlite, with Drizzle). Load it before any query, schema, index or migration change, including admin and stats pages, and before reviewing one. Covers EXPLAIN QUERY PLAN, indexes (covering, partial, multi-column), counts and pagination on big tables, N+1 and batching, D1's limits and query insights, and migrations on big live tables.
---

# SQLite, D1 and Drizzle: careful queries

Our apps run SQLite: Cloudflare D1 on TanStack-on-Cloudflare, `bun:sqlite` on TanStack-on-Bun, both through Drizzle. Generic SQL advice written for MySQL, Postgres or SQL Server often doesn't apply here. SQLite has one writer at a time, and its planner differs from theirs. D1 bills and throttles by rows read and written.

**Why this skill exists:** an admin page once read all 1.3 million rows of a table on every load, because nobody had looked at the query plan.

## When to load it

Load it before you write or review any of these:

- a query (Drizzle or raw `sql`);
- a schema change, index or migration;
- a cron job or backfill;
- an admin, stats or dashboard page.

They count too, even though only a few people open them.

## Checks before merge

Every query on a request path (page loads, server functions, oRPC procedures, frequent cron jobs) passes all of these. Write the result in the PR.

1. **It uses an index.** Run `EXPLAIN QUERY PLAN` on the exact SQL (see "Reading a plan").
   - Every table that can grow shows `SEARCH … USING INDEX …`, `USING COVERING INDEX …` or `USING INTEGER PRIMARY KEY`, never `SCAN <table>`.
   - A `SCAN` is fine only on a table that stays small by design, such as settings or a fixed list. Say so in a comment.
2. **No `COUNT(*)` over a big table on a page load.** SQLite counts by reading every row (or every index entry). Keep a counter instead:
   - a `counts` row updated in the same `batch` or transaction as the write;
   - or a total recomputed by a cron job.

   Show "1.3M" from the counter, not from `COUNT(*)`.
3. **No `ORDER BY` over a whole big table without an index that gives that order.**
   - `USE TEMP B-TREE FOR ORDER BY` in the plan means SQLite read and sorted every matching row before `LIMIT` cut them. Add an index that ends with the sort columns.
   - Paginate with keysets, not large `OFFSET`s: `WHERE (created_at, id) < (?, ?) ORDER BY created_at DESC, id DESC LIMIT 50`.
   - `OFFSET 100000` still reads 100,000 rows.
4. **Select only the columns you use.**
   - In Drizzle: `db.select({ id: t.id, name: t.name })`, not `db.select()` or `findMany()` without `columns`.
   - Fewer columns can let SQLite answer from a covering index without touching the table.
   - On D1, big rows also cost more to read.
5. **No N+1 loops.** Never run one query per item in a list (`for (const x of rows) await db.select()…`). Instead:
   - one query with a join or `inArray(t.id, ids)`;
   - or one D1 `db.batch([...])`.

   Each D1 query is a network round trip. A Worker invocation can make at most 1,000.
6. **Big writes are chunked and batched.**
   - Insert or update many rows in batches (D1 `db.batch`; on `bun:sqlite`, a `db.transaction`).
   - Delete or backfill large sets in chunks of a few thousand, so other writers aren't blocked for long (see "Migrations on big live tables").
7. **A test fails on a full scan.** Each key query has a plan test in CI (see "The plan test").
8. **Admin and stats pages are cached or precomputed.**
   - Totals, charts and "top N" lists come from summary tables filled by a cron job, or from a cache (KV, the Cache API, TanStack Query `staleTime`).
   - They don't come from aggregates over the live tables on every load.
   - Admin lists paginate with keysets, like public ones.
9. **Hot, fixed-shape queries are prepared once.** Build them with Drizzle's `.prepare()` and `sql.placeholder()`, not per request, and call each through a function with typed arguments. On bun:sqlite, building a query costs more than running a small indexed one (25–50% of throughput in our benchmark); on D1 it saves Worker CPU only. Measure the ORM and driver cost as well as the plan.

## Reading a plan

```sql
EXPLAIN QUERY PLAN SELECT id, title FROM songs WHERE artist_id = ? ORDER BY released_at DESC LIMIT 20;
```

| Plan line | Meaning |
|---|---|
| `SEARCH songs USING INDEX songs_artist_released (artist_id=?)` | Good: jumps to the matching rows. |
| `SEARCH songs USING COVERING INDEX …` | Best: answered from the index alone, the table isn't read. |
| `SEARCH songs USING INTEGER PRIMARY KEY (rowid=?)` | Good: lookup by primary key. |
| `SCAN songs` | Reads the whole table. Not allowed on big tables. |
| `SCAN songs USING INDEX …` | Reads the whole index in order. Still every row, unless a `LIMIT` stops it early with no sort step. |
| `USE TEMP B-TREE FOR ORDER BY` / `GROUP BY` / `DISTINCT` | Sorts every matching row first. Add an index that gives the order. |

The same plan shows on D1:
- **remote:** `bunx cf d1 raw <database-id> --sql "EXPLAIN QUERY PLAN …"` (the id is `D1_ID` in `apps/web/cloudflare.config.ts`; cf runs on Node);
- **local:** add `--local`.

To get Drizzle's exact SQL, call `.toSQL()` on the query: `{ sql, params }`.

## Indexes

- **Multi-column order matters.** SQLite uses an index from its leftmost column onwards:
  - put the equality columns first (`artist_id`), then the range or sort column (`released_at`);
  - an index on `(a, b)` helps `WHERE a = ?` and `WHERE a = ? ORDER BY b`, but not `WHERE b = ?`.
- **Covering index:** add the selected columns at the end, so a hot list never reads the table. Example: `(artist_id, released_at, id, title)`.
- **Partial index:** index only the rows a hot query asks for (`CREATE INDEX … WHERE deleted_at IS NULL`). It's smaller and cheaper to keep up. The query must repeat the same condition.
- **Don't over-index.** Every index slows every write to its table and takes storage (D1's 10 GB cap includes indexes).
  - Add an index for a query that runs, not "just in case".
  - Drop indexes nothing uses.
- **Functions defeat indexes.**
  - `WHERE lower(name) = ?` or `WHERE date(created_at) = ?` can't use a plain index on the column. Store a normalized column, or index the expression.
  - `LIKE '%x%'` can't use one at all. Use full-text search (FTS5) or the search service (Meilisearch).
- **In Drizzle:** declare indexes in `schema.ts`, then run `bun run db:generate`:
  - `index('songs_artist_released').on(t.artistId, t.releasedAt)`;
  - `uniqueIndex(…)`;
  - `.where(sql\`…\`)` for a partial index.
- **After adding indexes, run `PRAGMA optimize;`** so the planner has fresh statistics (SQLite and Cloudflare both recommend it after `CREATE INDEX`).
  - Put it at the end of the migration.
  - On `bun:sqlite`, also run it on a long-lived connection about once a day.

## The plan test

The plan test runs in `bun test`. It needs no server and no D1:

- open a `bun:sqlite` `:memory:` database;
- apply the project's real migrations (`apps/web/drizzle/*.sql`);
- run `EXPLAIN QUERY PLAN` on each key query's `.toSQL()`;
- fail on `SCAN <big table>` or `USE TEMP B-TREE`.

D1 runs the same SQLite engine, so the plan matches what D1 does.

`template/db-sqlite-bun/apps/web/src/db/index.test.ts` in the starter has the shape:

```ts
const plan = db.$client.query(`EXPLAIN QUERY PLAN ${sql}`).all(...params) as { detail: string }[]
const details = plan.map((row) => row.detail).join(' | ')
expect(details).not.toMatch(/\bSCAN (songs|plays)\b/)
expect(details).not.toContain('USE TEMP B-TREE')
```

Add a line for every new request-path query on a table that can grow.

## Cloudflare D1

**Limits (Workers Paid):**

| Limit | Value |
|---|---|
| Database size | 10 GB (a hard cap) |
| Queries per Worker invocation | 1,000; a `batch()` counts as one |
| Bound parameters per query | 100; chunk big `inArray` lists |
| SQL statement length | 100 KB |
| Row, string or BLOB size | 2 MB |
| Columns per table | 100 |
| Query duration | 30 s, which also covers a whole batch |

D1 has one writer per database, and long statements queue everyone else.

**`db.batch([...])`** sends several statements in one round trip as one transaction. They run in order. If one fails, the whole batch rolls back. Use it:

- for a write plus its counter update;
- for a page's several reads;
- for chunked inserts.

**Costs:** every result's `meta` has `rows_read` and `rows_written`, and D1 bills by those. Log them for new queries in development, and compare them with the rows actually returned.

**Query insights:** `bunx cf d1 insights queries --database-id <database-id> --order-by rows_read --since <RFC 3339 time, at most 7 days back>` lists the top queries with these fields:

- `avgRowsRead` and `totalRowsRead`;
- `avgDurationMs`;
- `numberOfTimesRun`;
- `queryEfficiency` (rows returned ÷ rows read).

The data keeps 31 days. Notes:

- Check it after a launch or a big feature, and before optimization passes.
- A query reading thousands of rows to return 20 needs an index.
- `--sort-by` also takes `time`, `writes` and `count`.
- Check `--help` for the other sort orders (`duration`, `executions`).

**Migrations:** `bun run db:migrate` in `apps/web` (`db:migrate:local` for dev; both run `cf d1 migrations apply <database-id> --dir drizzle`). A migration that fails is rolled back, and the ones before it stay applied.

## bun:sqlite

**One writer:** WAL mode lets readers carry on while one writer writes, but writes still go one at a time. Keep write transactions short.

**Write transactions:**
- Keep `await`, fetches and other slow work out of a transaction.
- Prepare the data first, then write.

**Busy errors:** set `PRAGMA busy_timeout`, so a second writer waits instead of failing at once with `SQLITE_BUSY`.

**Cron jobs** (they should never overload the database):
- Jobs run one after another, never in parallel.
- Big sweeps are paced: a chunk, a short pause, the next chunk.

## Migrations on big live tables

**Measure first.** Before adding an index to a table with more than about 100,000 rows:
- Time `CREATE INDEX` on a production-size copy.
  - On `bun:sqlite`: copy the Litestream backup.
  - On D1: export it from the dashboard (cf 1.0 has no export command) and load it into a local SQLite.
- `CREATE INDEX` reads the whole table and blocks writes while it runs. On D1 it also has to fit in the 30-second query limit.
- Put the timing in the PR, and run it off-peak.

**Adding a column:** `ALTER TABLE … ADD COLUMN` doesn't rewrite the table, and takes the same time at any size. Its rules:
- A `NOT NULL` column needs a non-NULL constant default.
- The default can't be `CURRENT_TIMESTAMP` or an expression in parentheses.
- No `PRIMARY KEY` or `UNIQUE`.
- With foreign keys on, a `REFERENCES` column must default to NULL.

If you need a computed value, add the column as nullable, backfill it, and enforce the value in code.

**Changing or dropping a constraint:** Drizzle rebuilds the table (create a copy, copy the rows, swap). That rewrites every row and blocks writes for the whole copy. Treat it like a big index: measure it first, run it off-peak, and say so in the PR.

**Backfills run in chunks**, never as one `UPDATE` over millions of rows:
- Use a keyset over the primary key: `WHERE id > ? ORDER BY id LIMIT 5000`.
- Write each chunk in its own transaction or `batch`.
- Pause between chunks, and make each step safe to run again.
- Run the backfill from a script or a job, not inside the migration.

**Large deletes** use the same chunks.

**Migration files:** never edit generated migrations by hand. For data steps, use `drizzle-kit generate --custom`, which makes an empty migration you fill in.

## Sources

- SQLite:
  - query planner: sqlite.org/queryplanner.html and sqlite.org/optoverview.html;
  - `EXPLAIN QUERY PLAN`: sqlite.org/eqp.html;
  - partial indexes: sqlite.org/partialindex.html;
  - `ANALYZE` and `PRAGMA optimize`: sqlite.org/lang_analyze.html;
  - WAL: sqlite.org/wal.html;
  - locking: sqlite.org/lockingv3.html;
  - `ALTER TABLE`: sqlite.org/lang_altertable.html.
- Cloudflare D1 (developers.cloudflare.com/d1):
  - limits: platform/limits;
  - batch: worker-api/d1-database;
  - query insights: observability/metrics-analytics;
  - indexes: best-practices/use-indexes;
  - migrations: reference/migrations.
- Drizzle (orm.drizzle.team/docs):
  - indexes and constraints: indexes-constraints;
  - batch: batch-api;
  - migrations: kit-custom-migrations.
