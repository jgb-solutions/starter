import { canOpenAdmin, roleOf } from '@__APP_SLUG__/core/roles'
import { authServer } from '@jgb-solutions/kit/auth/server'
import { attempts, getAuth } from './auth'
import { asVisitor } from './visitor'

/**
 * The website's sign-in, sign-up and password change. Better Auth limits only requests to /api/auth,
 * never a call made here, so these go through the kit's account functions, which count each try by
 * address and by account (./limits.ts) before the password is checked.
 */
export function formAccounts(request: Headers, peer: string | undefined) {
  const visitor = asVisitor(request, peer)
  const { headers } = visitor
  const kit = authServer({ auth: getAuth, headers: () => headers, roleOf, canOpenAdmin, rateLimit: { storage: attempts.storage } })
  /** `tested`: the action checks a password, so a right one gives its tries back. */
  const counted = <T extends { ok: boolean }>(tested: boolean, work: () => Promise<T>) =>
    attempts.during(visitor, (result: T) => tested && result.ok, work)
  return {
    signIn: (input: Parameters<typeof kit.signIn>[0]) => counted(true, () => kit.signIn(input)),
    /** Never given back: the limit is on how many accounts an address may make. */
    signUp: (input: Parameters<typeof kit.signUp>[0]) => counted(false, () => kit.signUp(input)),
    changePassword: (input: Parameters<typeof kit.changePassword>[0]) => counted(true, () => kit.changePassword(input)),
  }
}
