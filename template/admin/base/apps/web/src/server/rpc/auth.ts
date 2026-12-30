import { authMiddleware } from '@jgb-solutions/kit/auth/orpc'
import { canOpenAdmin } from '@__APP_SLUG__/core/roles'
import { getRequestHeaders } from '@tanstack/react-start/server'
import { currentViewer, type Viewer } from '../account'
import { passesAccess } from '../auth/cf-access'

/**
 * Sign-in for the RPC router (src/server/rpc/router.ts), the same for every caller: the website's
 * session cookie and an app's `Authorization: Bearer <session token>` both reach Better Auth's
 * session check (src/server/account.ts, with the bearer plugin), and `withUser` turns either into
 * `context.user` (AuthUserSchema in packages/core/src/auth-user.ts). The middleware comes from
 * @jgb-solutions/kit, the same in every app.
 *
 * Procedures that need a person use `requireUser` or `requireAdmin` (UNAUTHORIZED or FORBIDDEN).
 * Their answers are per person, so these mark them `private, no-store`: no CDN ever keeps them (and
 * they're POST_ONLY in packages/core/src/rpc/cache.test.ts; account-cache.test.ts fails if an
 * `account.*` or `admin.*` procedure is ever listed as cacheable).
 *
 * `requireAdmin`: the same two locks as the panel: a role that may open it (packages/core/src/roles.ts),
 * read fresh from the database, and Cloudflare Access's token (../auth/cf-access.ts).
 * @public `requireAdmin` is for the project's own admin procedures (the panel itself uses server functions).
 */
export const { withUser, requireUser, requireAdmin } = authMiddleware<Viewer>({
  viewer: () => currentViewer(),
  freshViewer: () => currentViewer({ fresh: true }),
  adminCheck: () => passesAccess(getRequestHeaders()),
  canOpenAdmin,
})
