import type { Translator } from '@jgb-solutions/kit/i18n'
import { ACCOUNT_NOT_LINKED, authErrorCode, GOOGLE_ALREADY_LINKED, GOOGLE_EMAIL_NOT_CONFIRMED } from '@jgb-solutions/kit/auth/rules'
import type { AccountsMessages } from './accounts-i18n'
import { PASSWORD_MIN, USERNAME_MAX, USERNAME_MIN, USERNAME_PATTERN } from './roles'

/**
 * The accounts pages' error codes and redirect check. Browser-safe. The words themselves are in the
 * accounts catalogs (messages/accounts/<language>.ts, `errors`), one key per code below.
 */
export const AUTH_ERROR_CODES = [
  'INVALID_EMAIL_OR_PASSWORD',
  'INVALID_USERNAME_OR_PASSWORD',
  'USERNAME_IS_ALREADY_TAKEN',
  'USERNAME_TOO_SHORT',
  'USERNAME_TOO_LONG',
  'INVALID_USERNAME',
  'PASSWORD_TOO_SHORT',
  'INVALID_EMAIL',
  'BANNED_USER',
  'USER_ALREADY_EXISTS',
  'USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL',
  'INVALID_PASSWORD',
  'TOO_MANY_REQUESTS',
  'AUTH_CANCELLED',
  'PASSKEY_NOT_FOUND',
  // Removing a passkey asks for a sign-in from the last five minutes
  'REAUTH_REQUIRED',
  ACCOUNT_NOT_LINKED,
  GOOGLE_ALREADY_LINKED,
  GOOGLE_EMAIL_NOT_CONFIRMED,
] as const
export type AuthErrorCode = (typeof AUTH_ERROR_CODES)[number]

function isAuthErrorCode(code: string): code is AuthErrorCode {
  return AUTH_ERROR_CODES.some((known) => known === code)
}

/** The message for a Better Auth error code, in the page's language; unknown codes get the general one. */
export function authError(t: Translator<AccountsMessages>, code: string): string {
  return isAuthErrorCode(code) ? t(`errors.${code}`) : t('errors.fallback')
}

/**
 * The message for an `?error=` that Google's redirect brought back (kit's authErrorCode turns Better
 * Auth's codes into ours), or undefined: a link can never put its own words on the page.
 */
export function googleErrorText(t: Translator<AccountsMessages>, error: unknown): string | undefined {
  const code = authErrorCode(typeof error === 'string' ? error.slice(0, 100) : '')
  return code === ACCOUNT_NOT_LINKED || code === GOOGLE_ALREADY_LINKED || code === GOOGLE_EMAIL_NOT_CONFIRMED
    ? authError(t, code)
    : undefined
}

/** A redirect target from the URL, only if it's a path on this site. */
export function safeRedirect(value: unknown): string | undefined {
  return typeof value === 'string' && isSafeRedirectPath(value) ? value : undefined
}

/** Control characters (browsers drop tab, CR and LF from URLs, so "/\t/evil.example" becomes "//evil.example") and backslashes (read as "/"). */
const UNSAFE = /[\u0000-\u001f\u007f\\]/

/**
 * True for a path on this site only: it starts with one "/", holds no control character or backslash
 * and no "//" before the query, also once percent-decoded (%09, %0a, %5c, %2f…), and resolves to this
 * site's own origin. No page of ours has an empty segment, and "/fr//evil.example" is "//evil.example"
 * once its language is removed by code that doesn't squash slashes (found in a real app).
 */
export function isSafeRedirectPath(path: string): boolean {
  if (path.length > 500 || !path.startsWith('/') || emptySegment(path) || UNSAFE.test(path)) return false
  let decoded: string
  try {
    decoded = decodeURIComponent(path)
  } catch {
    return false
  }
  if (UNSAFE.test(decoded) || emptySegment(decoded)) return false
  const base = 'https://this-site.invalid'
  return new URL(path, base).origin === base
}

/** A "//" in the path part (before "?" or "#"); the query and hash may hold anything. */
function emptySegment(path: string): boolean {
  return (path.split(/[?#]/, 1)[0] ?? '').includes('//')
}

/**
 * The sign-up form's problem, checked in the browser with the server's own rules (./roles.ts) before
 * sending, so the visitor reads it in the page's language: the server's Zod messages are English.
 * The server still checks everything (core/auth.ts).
 */
export function signUpProblem(form: { username: string; email: string; password: string }): AuthErrorCode | undefined {
  const username = form.username.trim().toLowerCase()
  if (username.length < USERNAME_MIN) return 'USERNAME_TOO_SHORT'
  if (username.length > USERNAME_MAX) return 'USERNAME_TOO_LONG'
  if (!USERNAME_PATTERN.test(username)) return 'INVALID_USERNAME'
  const email = form.email.trim()
  if (email && (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))) return 'INVALID_EMAIL'
  if (form.password.length < PASSWORD_MIN) return 'PASSWORD_TOO_SHORT'
  return undefined
}
