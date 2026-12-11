import { createMobileAuth, type SecureStorage } from '@jgb-solutions/kit/auth/expo'
import type { Translator } from '@jgb-solutions/kit/i18n'
import type { AccountsMessages } from '@__APP_SLUG__/core/accounts-i18n'
import { authError } from '@__APP_SLUG__/core/auth-text'
import { setAuthHeaders } from './auth-headers'

/**
 * The app's sign-in, without anything native, so it runs in tests: auth.ts passes in the phone's
 * secure storage and the RPC call for the signed-in person. Same accounts as the website (Better
 * Auth at /api/auth, with the bearer plugin): the session comes back as a token, kept in secure
 * storage and sent as `Authorization: Bearer` with every RPC call.
 */
export function createAppAuth<User>(options: {
  origin: string
  storage: SecureStorage
  tokenKey: string
  /** The signed-in person: `rpc.account.me()`, typed by the contract (packages/core/src/auth-user.ts). */
  fetchMe: () => Promise<User>
  /** A random UUID (expo-crypto's randomUUID): React Native's Hermes has no global crypto. */
  randomId?: () => string
  fetch?: typeof fetch
}) {
  const auth = createMobileAuth<User>(options)
  setAuthHeaders(auth.authHeaders)
  return auth
}

/**
 * What a failed sign-in says: the website's wording (core/auth-text), plus the app's own cases
 * (the accounts catalogs' `app` group). `t` comes from `useAccountsT()`.
 */
export function authMessage(t: Translator<AccountsMessages>, code: string, origin: string): string {
  if (code === 'NETWORK') return t('app.unreachable', { origin })
  // Google's account sheet (src/lib/google-sign-in.ts).
  if (code === 'GOOGLE_NO_ACCOUNT') return t('app.googleNoAccount')
  if (code === 'GOOGLE_FAILED' || code === 'GOOGLE_UNAVAILABLE') return t('app.googleFailed')
  return authError(t, code)
}
