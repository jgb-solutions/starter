# google-credential (the app's own Expo module)

"Continue with Google" on Android, in about 50 lines of Kotlin, instead of a third-party wrapper.

- **What it does:** shows Google's account sheet (Android Credential Manager, Sign in with Google) and returns the Google **ID token** issued for the site's **web** OAuth client. Nothing else: no access token, no scopes, nothing stored.
- **Where the token goes:** `src/lib/google-sign-in.ts` passes it to kit's `auth.signInWithGoogle(idToken)` (or `auth.linkGoogle` from the account screen). Better Auth checks the token's audience is the web client (`GOOGLE_CLIENT_ID` on the server) and signs in, signs up or joins exactly like the website's Google sign-in (`docs/ADMIN.md`).
- **The client IDs:** the app passes the web client ID (`EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID`) as `serverClientId`. Google matches the installed app by package name and signing certificate against the **Android** OAuth clients in the project's Google Cloud project: one per signing key (Play's app signing key, and the upload key for test builds), each with its SHA-1. No Android client ID is used in code.
- **Errors** (`error.code`): `ERR_CANCELLED` (the person closed the sheet), `ERR_NO_ACCOUNT` (no Google account on the device), `ERR_NO_ACTIVITY`, `ERR_FAILED`.
- **Android only.** On iOS (and in Expo Go, and in builds made before the module was added) `requireOptionalNativeModule` finds nothing, so the button isn't shown.
- **Dependencies:** `androidx.credentials:credentials` and `credentials-play-services-auth` 1.5.0, `com.google.android.libraries.identity.googleid:googleid` 1.1.1 (`android/build.gradle`).
- **Testing:** needs a development build (`bunx expo run:android` or EAS), not Expo Go: first on the emulator with a Google account signed in to the device (a build signed with the upload key), then on a build installed from Play's internal track (the Play signing key's client).
