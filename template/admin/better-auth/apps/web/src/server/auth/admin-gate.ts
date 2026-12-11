import { type SessionUser, toAuthUser } from '@jgb-solutions/kit/auth'
import { canOpenAdmin, roleOf } from '@__APP_SLUG__/core/roles'

/**
 * Who may use the admin panel's server functions: the session's person read through kit's
 * toAuthUser (the same rule as the RPC middleware and the pages, so a suspended account is signed
 * out here too, even while its session cookie is still cached), with an admin-panel role. Null for
 * everyone else.
 */
export function adminFromSession(user: SessionUser | null | undefined) {
  const viewer = toAuthUser(user, roleOf)
  return viewer && canOpenAdmin(viewer.role) ? viewer : null
}
