import { createRpcClient, ORPCError } from '@__APP_SLUG__/core/rpc/client'
import { expect, test } from './fixtures'
import { ensureAdmin } from './auth-helpers'
import { BASE_URL, E2E_ADMIN } from './env'

/** `account.me` over RPC, the way the mobile app calls it: signed out, with the site's cookie, and with a Bearer token. */
test('account.me answers UNAUTHORIZED when signed out', async () => {
  const error = await createRpcClient({ origin: BASE_URL })
    .account.me()
    .catch((e: unknown) => e)
  expect(error).toBeInstanceOf(ORPCError)
  expect((error as ORPCError<string, unknown>).code).toBe('UNAUTHORIZED')
})

test('account.me knows the caller by cookie and by Bearer token, and is never cached', async () => {
  await ensureAdmin()
  const signIn = await fetch(`${BASE_URL}/api/auth/sign-in/email`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', origin: BASE_URL },
    body: JSON.stringify({ email: E2E_ADMIN.email, password: E2E_ADMIN.password }),
  })
  expect(signIn.status).toBe(200)

  // The website's way: the session cookie.
  const cookie = signIn.headers
    .getSetCookie()
    .map((c) => c.split(';')[0])
    .join('; ')
  const byCookie = await createRpcClient({ origin: BASE_URL, headers: () => ({ cookie }) }).account.me()
  expect(byCookie).toMatchObject({ username: E2E_ADMIN.username, email: E2E_ADMIN.email, role: 'admin' })

  // The app's way: the token Better Auth's bearer plugin returns, sent as Authorization: Bearer.
  const token = signIn.headers.get('set-auth-token') ?? ''
  expect(token).not.toBe('')
  const byBearer = await createRpcClient({ origin: BASE_URL, headers: () => ({ authorization: `Bearer ${token}` }) }).account.me()
  expect(byBearer).toMatchObject({ email: E2E_ADMIN.email, role: 'admin' })

  const raw = await fetch(`${BASE_URL}/api/rpc/account/me`, {
    method: 'POST',
    headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
    body: '{}',
  })
  expect(raw.headers.get('cache-control')).toBe('private, no-store')
})
