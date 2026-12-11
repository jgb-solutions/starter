/**
 * Passkeys in the browser: the WebAuthn ceremony with @simplewebauthn/browser (loaded only when a
 * passkey button is pressed), against Better Auth's own passkey endpoints at /api/auth/passkey/*. The
 * session and challenge cookies are same-origin, so no auth library ships to the browser.
 */
type Outcome = { ok: true } | { ok: false; code: string }

const AUTH = '/api/auth/passkey'

async function call(path: string, init?: RequestInit): Promise<{ ok: boolean; body: unknown }> {
  const response = await fetch(`${AUTH}/${path}`, { credentials: 'same-origin', ...init })
  return { ok: response.ok, body: await response.json().catch(() => null) }
}

const codeOf = (body: unknown) =>
  typeof body === 'object' && body !== null && 'code' in body && typeof body.code === 'string' ? body.code : 'fallback'

const post = (path: string, body: unknown) =>
  call(path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })

/** Signs in with a passkey on this device. On success the session cookie is set: reload the page. */
export async function signInWithPasskey(): Promise<Outcome> {
  const { startAuthentication } = await import('@simplewebauthn/browser')
  type Options = Parameters<typeof startAuthentication>[0]['optionsJSON']
  const options = await call('generate-authenticate-options')
  if (!options.ok) return { ok: false, code: codeOf(options.body) }
  let response: Awaited<ReturnType<typeof startAuthentication>>
  try {
    response = await startAuthentication({ optionsJSON: options.body as Options })
  } catch {
    return { ok: false, code: 'AUTH_CANCELLED' }
  }
  const verified = await post('verify-authentication', { response })
  return verified.ok ? { ok: true } : { ok: false, code: codeOf(verified.body) }
}

/** Adds a passkey to the signed-in account (the account page). */
export async function addPasskey(name: string): Promise<Outcome> {
  const { startRegistration } = await import('@simplewebauthn/browser')
  type Options = Parameters<typeof startRegistration>[0]['optionsJSON']
  const options = await call(`generate-register-options?name=${encodeURIComponent(name)}`)
  if (!options.ok) return { ok: false, code: codeOf(options.body) }
  let response: Awaited<ReturnType<typeof startRegistration>>
  try {
    response = await startRegistration({ optionsJSON: options.body as Options })
  } catch {
    return { ok: false, code: 'AUTH_CANCELLED' }
  }
  const verified = await post('verify-registration', { response, name })
  return verified.ok ? { ok: true } : { ok: false, code: codeOf(verified.body) }
}
