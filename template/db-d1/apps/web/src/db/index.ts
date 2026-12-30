import { env } from 'cloudflare:workers'
import { withoutValues } from '@jgb-solutions/kit/db'
import { drizzle } from 'drizzle-orm/d1'
import * as schema from './schema'

/**
 * Server-only database handle: Cloudflare D1 through the `DB` binding in cloudflare.config.ts. In
 * `cf dev` and `vite preview` it's a local SQLite file under .cloudflare/state.
 *
 * D1 runs one query at a time per database: keep hot paths to a few indexed queries, use
 * `db.batch()` for several writes, and don't write a row per page view (see the README).
 *
 * A failed query's error says which one and why, never the values it was asked with (`withoutValues`), Better Auth's queries included.
 */
export async function getDb() {
  return withoutValues(drizzle(env.DB, { schema }))
}

export { schema }
