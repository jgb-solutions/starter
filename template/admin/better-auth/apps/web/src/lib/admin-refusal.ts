/**
 * Why an admin call was refused. A server function's error reaches the page with its message only, so
 * these are the messages: the server throws one, the panel reads it.
 */
export const ADMIN_REFUSED = {
  /** Access's token is missing or has ended. */
  access: 'admin-refused:access',
  /** The app's own session has ended. */
  session: 'admin-refused:session',
  /** Signed in, without an admin-panel role. */
  role: 'admin-refused:role',
} as const

export type AdminRefusal = (typeof ADMIN_REFUSED)[keyof typeof ADMIN_REFUSED]

export const refusalOf = (error: unknown): AdminRefusal | null =>
  (error instanceof Error && Object.values(ADMIN_REFUSED).find((refusal) => refusal === error.message)) || null

/** When this tab last reloaded by itself: once in a while only, so a real refusal can't loop. */
const RELOADED_AT = 'admin-refused-reload'
const AGAIN_AFTER_MS = 30_000

/**
 * Loads the page again: a full load goes back through Access, or on to sign-in. False when that was
 * just tried, or can't be remembered.
 */
export function reloadOnce(): boolean {
  try {
    if (Date.now() - Number(sessionStorage.getItem(RELOADED_AT) ?? 0) < AGAIN_AFTER_MS) return false
    sessionStorage.setItem(RELOADED_AT, String(Date.now()))
  } catch {
    return false
  }
  window.location.reload()
  return true
}
