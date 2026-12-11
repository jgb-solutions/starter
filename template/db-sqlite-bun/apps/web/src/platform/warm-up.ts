import { getDb } from '../db'

/** What the server prepares before taking requests (src/platform/startup.ts): the database, migrated. */
export async function warmUp(): Promise<void> {
  await getDb()
}
