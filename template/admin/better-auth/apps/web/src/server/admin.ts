import { BanUserSchema, ListUsersSchema, SetRoleSchema, UserIdSchema } from '@__APP_SLUG__/core/auth'
import { isPlaceholderEmail } from '@jgb-solutions/kit/auth/rules'
import { createServerFn, createServerOnlyFn } from '@tanstack/react-start'
import { getRequestHeaders } from '@tanstack/react-start/server'
import { APIError } from 'better-auth/api'
import { count, countDistinct, sql } from 'drizzle-orm'
import { getDb, schema } from '@/db'
import { adminFromSession } from './auth/admin-gate'
import { getAuth } from './auth/auth'
import { ForbiddenError } from './errors'
import { validate } from './validate'

/**
 * The admin panel's server functions (website only: the mobile app doesn't get admin screens).
 * Every one checks the caller may open the panel; Better Auth's admin endpoints check their own
 * permissions again.
 */

const PAGE_SIZE = 25

const requireAdmin = createServerOnlyFn(async () => {
  const headers = getRequestHeaders()
  const session = await (await getAuth()).api.getSession({ headers })
  const user = adminFromSession(session?.user)
  if (!user) throw new ForbiddenError()
  return { headers, user }
})

async function adminAction(action: () => Promise<unknown>): Promise<{ ok: true } | { ok: false; message: string }> {
  try {
    await action()
    return { ok: true }
  } catch (error) {
    if (error instanceof APIError) return { ok: false, message: error.body?.message ?? error.message }
    throw error
  }
}

export const getAdminOverview = createServerFn({ method: 'GET' }).handler(async () => {
  await requireAdmin()
  const db = await getDb()
  // Three small counts, run together (the passkey one from its user_id index). A role column holds a
  // comma-separated list ("user,admin": Better Auth's admin plugin and admin:promote both write it so),
  // so the admin count looks for `admin` in the list, not for a column that equals it.
  const [[users], [admins], [withPasskey]] = await Promise.all([
    db.select({ n: count() }).from(schema.user),
    db
      .select({ n: count() })
      .from(schema.user)
      .where(sql`',' || replace(coalesce(${schema.user.role}, ''), ' ', '') || ',' LIKE '%,admin,%'`),
    db.select({ n: countDistinct(schema.passkey.userId) }).from(schema.passkey),
  ])
  return { users: users.n, admins: admins.n, withPasskey: withPasskey.n }
})

export const listUsers = createServerFn({ method: 'GET' })
  .validator(validate(ListUsersSchema))
  .handler(async ({ data }) => {
    const { headers } = await requireAdmin()
    const result = await (
      await getAuth()
    ).api.listUsers({
      query: {
        limit: PAGE_SIZE,
        offset: (data.page - 1) * PAGE_SIZE,
        sortBy: 'createdAt',
        sortDirection: 'desc',
        // An address searches emails; anything else, names (an account's name is its username when made here).
        ...(data.search
          ? {
              searchValue: data.search,
              searchField: data.search.includes('@') ? ('email' as const) : ('name' as const),
              searchOperator: 'contains' as const,
            }
          : {}),
      },
      headers,
    })
    return {
      total: result.total,
      pageSize: PAGE_SIZE,
      users: result.users.map((u) => ({
        id: u.id,
        name: u.name,
        username:
          ('displayUsername' in u && typeof u.displayUsername === 'string' && u.displayUsername) ||
          ('username' in u && typeof u.username === 'string' && u.username) ||
          u.name,
        // Placeholder addresses (accounts made without one) are never shown.
        email: isPlaceholderEmail(u.email) ? null : u.email,
        role: u.role ?? 'user',
        banned: Boolean(u.banned),
        createdAt: new Date(u.createdAt).toISOString(),
      })),
    }
  })

export const setUserRole = createServerFn({ method: 'POST' })
  .validator(validate(SetRoleSchema))
  .handler(async ({ data }) => {
    const { headers, user } = await requireAdmin()
    if (data.userId === user.id) return { ok: false as const, message: "You can't change your own role." }
    return adminAction(async () => (await getAuth()).api.setRole({ body: { userId: data.userId, role: data.role }, headers }))
  })

export const banUser = createServerFn({ method: 'POST' })
  .validator(validate(BanUserSchema))
  .handler(async ({ data }) => {
    const { headers, user } = await requireAdmin()
    if (data.userId === user.id) return { ok: false as const, message: "You can't ban yourself." }
    return adminAction(async () => (await getAuth()).api.banUser({ body: { userId: data.userId, banReason: data.reason }, headers }))
  })

export const unbanUser = createServerFn({ method: 'POST' })
  .validator(validate(UserIdSchema))
  .handler(async ({ data }) => {
    const { headers } = await requireAdmin()
    return adminAction(async () => (await getAuth()).api.unbanUser({ body: { userId: data.userId }, headers }))
  })

/** A password nobody chose: 18 random bytes as base64url (24 characters). */
function temporaryPassword(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(18))
  return btoa(String.fromCharCode(...bytes))
    .replaceAll('+', '-')
    .replaceAll('/', '_')
}

/**
 * Sets a new password for someone who forgot theirs (there are no reset emails): a random one the
 * admin passes on privately, shown once. Their sessions end, so only the new password signs in.
 */
export const setUserPassword = createServerFn({ method: 'POST' })
  .validator(validate(UserIdSchema))
  .handler(async ({ data }): Promise<{ ok: true; password: string } | { ok: false; message: string }> => {
    const { headers, user } = await requireAdmin()
    if (data.userId === user.id) return { ok: false, message: 'Change your own password on your account page.' }
    const password = temporaryPassword()
    const result = await adminAction(async () => {
      const auth = await getAuth()
      await auth.api.setUserPassword({ body: { userId: data.userId, newPassword: password }, headers })
      await auth.api.revokeUserSessions({ body: { userId: data.userId }, headers })
    })
    return result.ok ? { ok: true, password } : result
  })
