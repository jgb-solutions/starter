import { getDb, schema } from '@/db'
import type { Probe } from '../health'

/** The database answers a one-row read (required: without it the site is down). */
export const databaseProbes: Record<string, Probe> = {
  database: async () => {
    const db = await getDb()
    await db.select({ id: schema.items.id }).from(schema.items).limit(1)
  },
}
