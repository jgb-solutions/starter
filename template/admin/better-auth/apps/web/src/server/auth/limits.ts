import { AsyncLocalStorage } from 'node:async_hooks'
import { forTheLog } from '@jgb-solutions/kit/log'
import type { BetterAuthRateLimitStorage } from 'better-auth'
import { and, eq, gt, inArray, lte, sql } from 'drizzle-orm'
import type { getDb } from '@/db'
import { attempt } from '@/db/auth-schema'

/**
 * Counts sign-in and sign-up tries in the app's own database, so every instance counts together: the
 * storage behind Better Auth's limits on /api/auth and the kit's limits on the website's forms
 * (./forms.ts). A try is counted before the password is checked, in one statement, so tries that come at
 * once can't slip past each other. A password that turns out to be right gives its tries back.
 *
 * When the database can't be written, `consume` throws and the try is refused: nothing is checked
 * uncounted. A sign-in writes its session to the same database, so it couldn't have succeeded anyway.
 */

type Rule = { window: number; max: number }
/** The app's database: D1 or bun:sqlite. */
type Db = Awaited<ReturnType<typeof getDb>>

/**
 * Tries on one account name, from any address. Anyone who knows a name can spend them, so the window is
 * short: it slows guessing down and never keeps the owner out for long (a passkey or Google still works
 * meanwhile). Replaces the kit's longer rule for the same count.
 */
export const ACCOUNT_RULE: Rule = { window: 5 * 60, max: 20 }
/** One address's share of that count: less than all of it, so one address alone never shuts the owner out. */
export const SHARE_RULE: Rule = { window: ACCOUNT_RULE.window, max: 15 }
/** How the kit names its per-account count (a hash of the name follows). */
const ACCOUNT_KEY = 'login:'
/** Finished counts deleted whenever a new one starts: more than are added, so they can't pile up. */
const SWEEP = 20

/** The finished counts to delete (exported for the query plan test). */
export const finishedAttempts = (db: Db, at: number) =>
  db
    .delete(attempt)
    .where(
      inArray(
        attempt.key,
        db.select({ key: attempt.key }).from(attempt).where(lte(attempt.endsAt, at)).orderBy(attempt.endsAt).limit(SWEEP),
      ),
    )

type Options = {
  db: () => Promise<Db>
  /** Keys the hash of what is counted. */
  secret: () => string
  now?: () => number
  /** The E2E test server: only requests that bring a test address are counted (./visitor.ts). */
  onlyMarked?: () => boolean
}

type Scope = { marked: boolean; address: string | null; taken: string[] }

export function attemptLimits({ db, secret, now = Date.now, onlyMarked = () => false }: Options) {
  const scopes = new AsyncLocalStorage<Scope>()
  const encoder = new TextEncoder()
  let signing: Promise<CryptoKey> | undefined

  /** The stored form of a key: an HMAC, so the table can't be read back into addresses or names. */
  async function hide(key: string): Promise<string> {
    signing ??= crypto.subtle.importKey('raw', encoder.encode(`attempts:${secret()}`), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
    const digest = await crypto.subtle.sign('HMAC', await signing, encoder.encode(key))
    return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('')
  }

  /** One try on `key`: whether it is within `rule`, and remembered to be given back if the password is right. */
  async function count(key: string, { window, max }: Rule, scope: Scope | undefined) {
    const stored = await hide(key)
    const database = await db()
    const at = now()
    const end = at + window * 1000
    const [row] = await database
      .insert(attempt)
      .values({ key: stored, count: 1, endsAt: end })
      .onConflictDoUpdate({
        target: attempt.key,
        set: {
          count: sql`CASE WHEN ${attempt.endsAt} <= ${at} THEN 1 ELSE ${attempt.count} + 1 END`,
          // Never longer than one window from now, should a clock have jumped.
          endsAt: sql`CASE WHEN ${attempt.endsAt} <= ${at} THEN ${end} ELSE min(${attempt.endsAt}, ${end}) END`,
        },
      })
      .returning({ count: attempt.count, endsAt: attempt.endsAt })
    if (!row) throw new Error('The sign-in try could not be counted.')
    if (row.count === 1) {
      // A side write: failing to tidy up never fails a sign-in.
      try {
        await finishedAttempts(database, at)
      } catch (error) {
        console.error('sign-in limits: finished counts not deleted:', forTheLog(error))
      }
    }
    if (row.count > max) return { allowed: false, retryAfter: Math.max(1, Math.ceil((row.endsAt - at) / 1000)) }
    scope?.taken.push(stored)
    return { allowed: true, retryAfter: null }
  }

  const storage: BetterAuthRateLimitStorage = {
    async consume(key, rule) {
      const scope = scopes.getStore()
      if (onlyMarked() && !scope?.marked) return { allowed: true, retryAfter: null }
      if (!key.startsWith(ACCOUNT_KEY)) return count(key, rule, scope)
      // This address's share first: once it is spent, the account's own count isn't touched.
      if (scope?.address) {
        const share = await count(`${scope.address}|${key}`, SHARE_RULE, scope)
        if (!share.allowed) return share
      }
      return count(key, ACCOUNT_RULE, scope)
    },
  }

  async function giveBack(keys: readonly string[]) {
    try {
      const database = await db()
      for (const key of keys)
        await database
          .update(attempt)
          .set({ count: sql`${attempt.count} - 1` })
          .where(and(eq(attempt.key, key), gt(attempt.count, 0)))
    } catch (error) {
      console.error('sign-in limits: a try was not given back:', forTheLog(error))
    }
  }

  return {
    storage,
    /**
     * Runs one request's account action. `succeeded` says the password was right: its tries are given
     * back, so signing in never uses up a limit.
     */
    async during<T>(
      { marked, address }: { marked: boolean; address: string | null },
      succeeded: (result: T) => boolean,
      work: () => Promise<T>,
    ): Promise<T> {
      const scope: Scope = { marked, address, taken: [] }
      const result = await scopes.run(scope, work)
      if (succeeded(result)) await giveBack(scope.taken)
      return result
    },
  }
}
