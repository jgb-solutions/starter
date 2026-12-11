## Accounts

The app signs in to the website's accounts (Better Auth, the accounts add-on), so a person has one account for both.

- `src/lib/auth.ts`: `auth` (from `@jgb-solutions/kit/auth/expo`'s `createMobileAuth`) and `useSession()`. Sign-in answers with a session token, kept in the phone's secure storage (`expo-secure-store`: Keychain on iOS, Keystore on Android) and sent as `Authorization: Bearer` with every RPC call (`src/lib/auth-headers.ts`). The server turns it into the same `context.user` as the website's cookie.
- Screens: `sign-in`, `sign-up` and `account` (who you are, sign out). Their words come from `packages/core/src/auth-text.ts`, the website's own, so both say the same thing.
- On launch, `auth.restore()` (in `src/app/_layout.tsx`) checks the saved session with `account.me`; a session the server no longer accepts signs the person out.
- Hermes (React Native's engine) has no global `crypto`, so `auth.ts` passes expo-crypto's `randomUUID` as kit's `randomId` (an account made without an email gets a random placeholder address).
- Tests: `bun test` in `apps/mobile` runs `src/lib/auth-core.test.ts` against a stand-in server.
- The app calls `EXPO_PUBLIC_API_URL`. Better Auth only accepts sign-ins from the site's own origins (the live site, a preview, `localhost`), so point it at one of those.

### Continue with Google (Android)

The sign-in screen shows "Continue with Google", and the account screen shows "Connect Google". Both appear only where the app's own native module, `modules/google-credential` (Android Credential Manager), is in the build and `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID` is set. That rules out iOS, Expo Go and builds made before the module was added. The module returns Google's ID token for the site's web OAuth client; kit's `auth.signInWithGoogle` and `auth.linkGoogle` send it to Better Auth, which applies the website's rules: a Google sign-in joins only an account whose address is confirmed.

To turn it on:

1. Google Cloud, in the project that holds the website's OAuth client: add an **Android** OAuth client per signing key, each with the app's package name and that key's SHA-1. That's the upload key for test builds, then Play's app signing key once the app is on Play.
2. Set `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID` to the **web** client's ID, the server's `GOOGLE_CLIENT_ID`, in `.env` and in the EAS build's environment.
3. Build with the native code (`bunx expo run:android` or an EAS build; Expo Go can't load it), then sign in with a Google account on the device.

Not in the app yet, on purpose:

- **Passkeys.** They need the app's signing set up first: an associated domain on iOS (`apple-app-site-association`) and the Android signing certificate in `assetlinks.json`. Then use kit's `auth.signInWithPasskey()` and `auth.addPasskey()` with `react-native-passkeys`. Until then, people add and use passkeys on the website.
- **Changing the password**: the account screen opens the website's account page for it.
