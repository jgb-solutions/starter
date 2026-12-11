import { randomUUID } from 'expo-crypto'
import * as SecureStore from 'expo-secure-store'
import { useSyncExternalStore } from 'react'
import { createAppAuth } from './auth-core'
import { API_URL, queryClient, rpc } from './rpc'

/**
 * The signed-in person in the app: `useSession()` in a screen, `auth.signIn(…)` and the rest from
 * @jgb-solutions/kit's createMobileAuth (kit/auth/expo). The token lives in the phone's secure
 * storage (Keychain on iOS, Keystore on Android), never in plain storage.
 *
 * "Continue with Google" is in src/lib/google-sign-in.ts (Android, with modules/google-credential).
 * Passkeys are left out on purpose: they need the app's signing set up first (apps/mobile/README.md,
 * "Accounts").
 */
export const auth = createAppAuth({
  origin: API_URL,
  storage: SecureStore,
  tokenKey: '__APP_SCHEME__.session',
  fetchMe: () => rpc.account.me(),
  // Hermes has no global crypto; sign-up without an email needs a random id for its placeholder address.
  randomId: randomUUID,
})

/** The session in a component: loading, out, or in with the person. */
export function useSession() {
  return useSyncExternalStore(auth.subscribe, auth.getSession)
}

/** Signs out here and on the server, and drops every cached answer that belonged to the person. */
export async function signOut() {
  await auth.signOut()
  queryClient.clear()
}
