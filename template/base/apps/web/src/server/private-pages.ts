/**
 * Pages that must never be stored by a shared cache (Cloudflare's edge, any zone cache
 * rule): their HTML differs per person, and CDN cache keys ignore cookies. Every stack's server
 * entry (src/server.ts) answers them with `private, no-store`, whatever the status, so a signed-in
 * page or a sign-in redirect meant for one visitor never reaches the next.
 */

/**
 * Paths whose pages depend on who's asking (the accounts add-ons'), and Better Auth's password pages
 * (a reset link carries a one-time token), in every language (/fr/account, /es/sign-in…). Add any
 * such route here.
 */
export const NEVER_CACHED = /^\/(?:[a-z]{2}\/)?(admin|account|sign-in|sign-up|forgot-password|reset-password)(\/|$)/i

/**
 * Cookies that mean a signed-in visitor: Better Auth's session token (its `__Secure-` name on
 * https), and `__session`, the cookie of Clerk and most hosted sign-in services (kept so an app
 * moved over later is never cached either).
 */
const SESSION_COOKIES = ['__session', 'better-auth.session_token', '__Secure-better-auth.session_token']

export const PRIVATE_HEADERS = { 'cache-control': 'private, no-store' } as const

/** True when the request's Cookie header holds a session cookie (exact name, not a suffix). */
export function hasSession(cookieHeader: string | null): boolean {
  if (!cookieHeader) return false
  const names = cookieHeader.split(';').map((part) => part.split('=')[0].trim())
  return names.some((name) => SESSION_COOKIES.includes(name))
}

/** True when this page's response must be `private, no-store`. */
export function isPerPerson(pathname: string, cookieHeader: string | null): boolean {
  return NEVER_CACHED.test(pathname) || hasSession(cookieHeader)
}
