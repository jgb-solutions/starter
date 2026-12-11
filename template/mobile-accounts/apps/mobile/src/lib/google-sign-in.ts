import { requireOptionalNativeModule } from 'expo'
import type { AuthResult } from '@jgb-solutions/kit/auth/expo'
import { auth } from './auth'

/**
 * "Continue with Google" in the app: Google's account sheet (our own module,
 * modules/google-credential) gives an ID token for the site's web OAuth client, and kit's
 * createMobileAuth signs in with it: the same accounts and rules as the website's Google sign-in.
 */
const WEB_CLIENT_ID = process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID

/** The native side. Null where it isn't in the installed app (iOS, Expo Go, builds made before it). */
type GoogleCredentialModule = { signIn(serverClientId: string): Promise<{ idToken: string }> }
const GoogleCredential = requireOptionalNativeModule<GoogleCredentialModule>('GoogleCredential')

/** The codes the Kotlin module rejects with (error.code). */
const GOOGLE_ERRORS = { cancelled: 'ERR_CANCELLED', noAccount: 'ERR_NO_ACCOUNT' } as const

/** Shown only where the native code is in the app (Android development and store builds) and the client ID is set. */
export const googleSignInAvailable = Boolean(GoogleCredential && WEB_CLIENT_ID)

/** Google's ID token from its account sheet; null when the person closed the sheet (nothing to say). */
async function googleIdToken(): Promise<{ ok: true; idToken: string } | { ok: false; code: string } | null> {
  if (!GoogleCredential || !WEB_CLIENT_ID) return { ok: false, code: 'GOOGLE_UNAVAILABLE' }
  try {
    return { ok: true, idToken: (await GoogleCredential.signIn(WEB_CLIENT_ID)).idToken }
  } catch (error) {
    const code = typeof error === 'object' && error !== null && 'code' in error ? String(error.code) : ''
    if (code === GOOGLE_ERRORS.cancelled) return null
    return { ok: false, code: code === GOOGLE_ERRORS.noAccount ? 'GOOGLE_NO_ACCOUNT' : 'GOOGLE_FAILED' }
  }
}

/** Signs in, signs up or joins with Google. Null when the person closed Google's sheet. */
export async function continueWithGoogle(): Promise<AuthResult | null> {
  const google = await googleIdToken()
  if (!google || !google.ok) return google
  return auth.signInWithGoogle(google.idToken)
}

/** "Connect Google" on the account screen. Null when the person closed Google's sheet. */
export async function connectGoogle(): Promise<AuthResult | null> {
  const google = await googleIdToken()
  if (!google || !google.ok) return google
  return auth.linkGoogle(google.idToken)
}
