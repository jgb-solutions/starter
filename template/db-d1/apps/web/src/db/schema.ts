import { sql } from 'drizzle-orm'
import { integer, sqliteTable, text } from 'drizzle-orm/sqlite-core'

/** Example table used by the home page. Replace it with the project's real tables. */
export const items = sqliteTable('items', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  name: text('name').notNull(),
  createdAt: integer('created_at', { mode: 'timestamp' })
    .notNull()
    .default(sql`(unixepoch())`),
})

/**
 * Running totals, one row per name ('items' for the example), so a page shows a count without
 * COUNT(*), which reads every row (the `sqlite-d1` skill). Triggers in the migrations keep each one
 * right on every insert and delete, whatever code path writes.
 */
export const counters = sqliteTable('counters', {
  name: text('name').primaryKey(),
  value: integer('value').notNull().default(0),
})
