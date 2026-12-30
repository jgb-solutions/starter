import {
  ChangePasswordSchema,
  GoogleConnectSchema,
  GoogleStartSchema,
  PasskeyIdSchema,
  SignInSchema,
  SignUpSchema,
} from '@__APP_SLUG__/core/auth'
import { DEFAULT_LOCALE, isLocale, type Locale, localizedPath } from '@__APP_SLUG__/core/locales'
import { placeholderEmail, type AuthUser } from '@jgb-solutions/kit/auth/rules'
import { authSettings, toAuthUser } from '@jgb-solutions/kit/auth'
import { roleOf, type Role } from '@__APP_SLUG__/core/roles'
import { createServerFn, createServerOnlyFn } from '@tanstack/react-start'
import { getRequestHeaders } from '@tanstack/react-start/server'
import { APIError } from 'better-auth/api'
import { getAuth } from './auth/auth'
import { ForbiddenError } from './errors'
import { validate } from './validate'

/**
 * The website's door to accounts: server functions the sign-in, sign-up and account pages call.
 * They call Better Auth on the server (its TanStack Start plugin sets the session cookies), so pages
 * ship no auth library to the browser.
 */

/** Better Auth's error code ("INVALID_USERNAME_OR_PASSWORD", "USERNAME_IS_ALREADY_TAKEN"…), for the page to word. */
type Result = { ok: true } | { ok: false; code: string }

async function run(action: () => Promise<unknown>): Promise<Result> {
  try {
    await action()
    return { ok: true }
  } catch (error) {
    if (error instanceof APIError) return { ok: false, code: String(error.body?.code ?? error.status) }
    throw error
  }
}

/** The signed-in person, the same shape with every sign-in provider (AuthUserSchema in packages/core). */
export type Viewer = AuthUser<Role>

/**
 * The caller (or null), from the website's session cookie or an app's `Authorization: Bearer` token.
 * Server functions and the RPC router (src/server/rpc/auth.ts) both read it here. A suspended
 * account counts as signed out; an account's placeholder address is never shown (email: null).
 */
export const currentViewer = createServerOnlyFn(async (options?: { fresh: boolean }): Promise<Viewer | null> => {
  const session = await (
    await getAuth()
  ).api.getSession({ headers: getRequestHeaders(), ...(options?.fresh ? { query: { disableCookieCache: true } } : {}) })
  return toAuthUser(session?.user, roleOf)
})

/** The signed-in person (or null). */
export const getViewer = createServerFn({ method: 'GET' }).handler(async () => ({ user: await currentViewer() }))

export const signIn = createServerFn({ method: 'POST' })
  .validator(validate(SignInSchema))
  .handler(async ({ data }) =>
    run(async () => {
      const auth = await getAuth()
      // A username or an email address: the same password either way.
      return data.login.includes('@')
        ? auth.api.signInEmail({ body: { email: data.login, password: data.password }, headers: getRequestHeaders() })
        : auth.api.signInUsername({ body: { username: data.login, password: data.password }, headers: getRequestHeaders() })
    }),
  )

export const signUp = createServerFn({ method: 'POST' })
  .validator(validate(SignUpSchema))
  .handler(async ({ data }) =>
    run(async () =>
      (await getAuth()).api.signUpEmail({
        // Better Auth needs an address per account: without one, a placeholder that is never shown or mailed.
        body: { name: data.username, username: data.username, email: data.email ?? placeholderEmail(), password: data.password },
        headers: getRequestHeaders(),
      }),
    ),
  )

export const signOut = createServerFn({ method: 'POST' }).handler(async () =>
  run(async () => (await getAuth()).api.signOut({ headers: getRequestHeaders() })),
)

/** Changes the signed-in person's password and signs out their other devices. */
export const changePassword = createServerFn({ method: 'POST' })
  .validator(validate(ChangePasswordSchema))
  .handler(async ({ data }) =>
    run(async () =>
      (await getAuth()).api.changePassword({
        body: { currentPassword: data.currentPassword, newPassword: data.password, revokeOtherSessions: true },
        headers: getRequestHeaders(),
      }),
    ),
  )

/** A passkey as the account page shows it. */
export type PasskeyRow = { id: string; name: string | null; createdAt: string }

/** The signed-in person's passkeys, newest first. Adding one runs in the browser (src/lib/passkey.ts). */
export const listMyPasskeys = createServerFn({ method: 'GET' }).handler(async (): Promise<PasskeyRow[]> => {
  if (!(await currentViewer())) throw new ForbiddenError()
  const rows = await (await getAuth()).api.listPasskeys({ headers: getRequestHeaders() })
  return rows
    .map((row) => ({ id: row.id, name: row.name ?? null, createdAt: new Date(row.createdAt).toISOString() }))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
})

/** Removes one of the signed-in person's passkeys (Better Auth checks it is theirs). */
export const removePasskey = createServerFn({ method: 'POST' })
  .validator(validate(PasskeyIdSchema))
  .handler(async ({ data }) =>
    run(async () => (await getAuth()).api.deletePasskey({ body: { id: data.id }, headers: getRequestHeaders() })),
  )

/**
 * "Continue with Google": on only when GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET are set (docs/ADMIN.md).
 * The sign-in, sign-up and account pages show the buttons only then.
 */
export const googleSignInOn = createServerFn({ method: 'GET' }).handler(() => authSettings(process.env).google !== null)

/** The language a page sent (already validated), English when it sent none. */
function localeOf(locale: string | undefined): Locale {
  return locale !== undefined && isLocale(locale) ? locale : DEFAULT_LOCALE
}

type GoogleStart = { ok: true; url: string } | { ok: false; code: string }

/** Better Auth's answer to a Google start: the address of Google's consent page, or the error code. */
async function googleUrl(start: () => Promise<{ url?: string | undefined }>): Promise<GoogleStart> {
  try {
    const answer = await start()
    return answer.url ? { ok: true, url: answer.url } : { ok: false, code: 'fallback' }
  } catch (error) {
    if (error instanceof APIError) return { ok: false, code: String(error.body?.code ?? error.status) }
    throw error
  }
}

/**
 * Starts "Continue with Google": the page goes to the address this returns. Google comes back to
 * /api/auth/callback/google, which signs in (or creates the account) and goes on to `redirect`, or
 * back to /sign-in (or /fr/sign-in…) with `?error=` (account_not_linked: an account with this address exists but its
 * address was never confirmed, so it signs in with its password and connects Google from /account).
 */
export const startGoogleSignIn = createServerFn({ method: 'POST' })
  .validator(validate(GoogleStartSchema))
  .handler(async ({ data }) => {
    const locale = localeOf(data.locale)
    const back = data.redirect ? `?redirect=${encodeURIComponent(data.redirect)}` : ''
    return googleUrl(async () =>
      (await getAuth()).api.signInSocial({
        body: {
          provider: 'google',
          callbackURL: data.redirect ?? localizedPath('/account', locale),
          errorCallbackURL: `${localizedPath('/sign-in', locale)}${back}`,
        },
        headers: getRequestHeaders(),
      }),
    )
  })

/** Whether the signed-in person has connected Google (the account page's "Connect Google"). */
export const myGoogleConnected = createServerFn({ method: 'GET' }).handler(async () => {
  if (!(await currentViewer())) throw new ForbiddenError()
  const accounts = await (await getAuth()).api.listUserAccounts({ headers: getRequestHeaders() })
  return accounts.some((account) => account.providerId === 'google')
})

/**
 * Connects Google to the signed-in account: afterwards "Continue with Google" signs into it. Google's
 * address may differ from the account's. Every session stays (@jgb-solutions/kit 0.2.2).
 * Errors come back to /account as `?error=` (another account already has this Google account, or
 * Google didn't confirm the address).
 */
export const connectGoogle = createServerFn({ method: 'POST' })
  .validator(validate(GoogleConnectSchema))
  .handler(async ({ data }) => {
    if (!(await currentViewer())) throw new ForbiddenError()
    const account = localizedPath('/account', localeOf(data.locale))
    return googleUrl(async () =>
      (await getAuth()).api.linkSocialAccount({
        body: { provider: 'google', callbackURL: `${account}?connected=google`, errorCallbackURL: account },
        headers: getRequestHeaders(),
      }),
    )
  })
