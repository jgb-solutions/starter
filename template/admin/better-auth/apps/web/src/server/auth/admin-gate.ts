import { type SessionUser, toAuthUser } from '@jgb-solutions/kit/auth'
import type { AuthUser } from '@jgb-solutions/kit/auth/rules'
import { canOpenAdmin, type Role, roleOf } from '@__APP_SLUG__/core/roles'
import { ADMIN_REFUSED, type AdminRefusal } from '../../lib/admin-refusal'

export type AdminCheck = { ok: true; user: AuthUser<Role> } | { ok: false; refusal: AdminRefusal }

/**
 * Who may use the admin panel: the admin's one lock is the account's role. The caller reads the
 * session fresh from the database (so a role taken away or a ban counts at once), read through kit's
 * toAuthUser (the same rule as everywhere else, so a suspended account is signed out).
 */
export function checkAdmin(sessionUser: SessionUser | null | undefined): AdminCheck {
  const user = toAuthUser(sessionUser, roleOf)
  if (!user) return { ok: false, refusal: ADMIN_REFUSED.session }
  return canOpenAdmin(user.role) ? { ok: true, user } : { ok: false, refusal: ADMIN_REFUSED.role }
}
