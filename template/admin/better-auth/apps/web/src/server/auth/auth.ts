import { drizzleAdapter } from '@better-auth/drizzle-adapter'
import { authSettings, standardAuthOptions } from '@jgb-solutions/kit/auth'
import { betterAuth } from 'better-auth'
import { tanstackStartCookies } from 'better-auth/tanstack-start'
import { inArray } from 'drizzle-orm'
import { DEFAULT_ROLE } from '@__APP_SLUG__/core/roles'
import { SITE } from '@__APP_SLUG__/core/site'
import { getDb } from '@/db'
import * as authSchema from '@/db/auth-schema'
import { ac, roles } from './access'
import { attemptLimits } from './limits'
import { passwordHashing } from './password'
import { ADDRESS_HEADER } from './visitor'

/**
 * Sign-in for the website and the mobile app: Better Auth, set up by @jgb-solutions/kit's standard
 * preset (the same in every JGB Solutions app): a username or email with a password, passkeys, roles
 * and user management through the admin plugin, the bearer plugin for the mobile app, rate limits.
 * No emails (a rule for free apps): addresses are optional and never confirmed, and a
 * forgotten password is replaced by a passkey or by an admin on /admin/users. Users live in the app's
 * own database (the tables in src/db/auth-schema.ts). Server-only: pages call server functions
 * (src/server/account.ts).
 *
 * The website signs in with a cookie; the mobile app sends `Authorization: Bearer <token>`, and both
 * reach the same session. Settings come from the environment on every stack: BETTER_AUTH_SECRET and
 * SIGN_UP (docs/ADMIN.md). Every
 * request reaching it goes through ./visitor.ts first, which says whose address it is.
 */
/** Every try on a password or a new account, counted in the database (./limits.ts). */
export const attempts = attemptLimits({
  db: getDb,
  secret: () => authSettings(process.env).secret,
  // The E2E test server counts only the tests that ask for it: all others share one address.
  onlyMarked: () => !authSettings(process.env).rateLimit,
})

async function createAuth() {
  const db = await getDb()
  const options = standardAuthOptions({
    appName: SITE.name,
    siteUrl: SITE.url,
    // Always on: what the E2E server skips is decided by the counter (above).
    settings: { ...authSettings(process.env), rateLimit: true },
    rateLimitStorage: attempts.storage,
    database: drizzleAdapter(db, { provider: '__AUTH_DB_PROVIDER__', schema: authSchema }),
    admin: { ac, roles, defaultRole: DEFAULT_ROLE, adminRoles: ['admin'] },
    // One query, for an account made without a username (it gets one from its name).
    takenUsernames: async (candidates) => {
      const rows = await db
        .select({ username: authSchema.user.username })
        .from(authSchema.user)
        .where(inArray(authSchema.user.username, candidates))
      return new Set(rows.map((row) => row.username ?? ''))
    },
    usernameFallback: 'member',
    // Passkeys follow the request's host (one of the preset's trusted hosts): the site, a preview and
    // each local port work, each with its own passkeys.
    passkeyOrigin: 'request',
    // argon2id through Bun.password on TanStack-on-Bun; Better Auth's own scrypt on Workers (./password.ts).
    ...(passwordHashing ? { password: passwordHashing } : {}),
    // The visitor's IP, for rate limits only: just the header ./visitor.ts writes, from what the host guarantees.
    ipAddressHeaders: [ADDRESS_HEADER],
    // Must stay last: lets server functions that call auth.api set the session cookies.
    lastPlugin: tanstackStartCookies(),
  })
  return betterAuth({
    ...options,
    databaseHooks: {
      ...options.databaseHooks,
      // Where and with what someone signed in is not our business, so it is never saved. The privacy page says so
      session: { create: { before: async (session) => ({ data: { ...session, ipAddress: null, userAgent: null } }) } },
    },
  })
}

let auth: ReturnType<typeof createAuth> | undefined

/** The Better Auth instance, created on first use (the database and settings are ready by then). */
export function getAuth() {
  auth ??= createAuth()
  return auth
}
