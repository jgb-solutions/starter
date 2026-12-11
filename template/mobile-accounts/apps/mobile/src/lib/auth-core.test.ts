/// <reference types="bun-types" />
import { describe, expect, test } from 'bun:test'
import { accountsTranslatorFor } from './accounts-text-core'
import { authMessage, createAppAuth } from './auth-core'
import { accountsFr } from '@__APP_SLUG__/core/messages/accounts/fr'
import { accountsEs } from '@__APP_SLUG__/core/messages/accounts/es'
import { authHeaders } from './auth-headers'

const ORIGIN = 'https://example.com'
const USER = { id: 'u1', username: 'maria', name: 'Maria', email: null, image: null, role: 'user' as const }

function memoryStorage() {
  const items = new Map<string, string>()
  return {
    items,
    getItemAsync: async (key: string) => items.get(key) ?? null,
    setItemAsync: async (key: string, value: string) => void items.set(key, value),
    deleteItemAsync: async (key: string) => void items.delete(key),
  }
}

/** Better Auth's answers, as the server gives them: a token in `set-auth-token` on sign-in. */
function fakeServer(seen: { url: string; init: RequestInit }[]) {
  return (async (url: string | URL | Request, init: RequestInit = {}) => {
    seen.push({ url: String(url), init })
    const path = new URL(String(url)).pathname
    if (path.endsWith('/sign-in/username')) {
      const body = JSON.parse(String(init.body)) as { password: string }
      if (body.password !== 'right-password-1234')
        return Response.json({ code: 'INVALID_USERNAME_OR_PASSWORD', message: 'Invalid username or password' }, { status: 401 })
      return Response.json({ token: 'session-token', user: { id: 'u1' } }, { headers: { 'set-auth-token': 'session-token' } })
    }
    if (path.endsWith('/sign-up/email')) return Response.json({ token: 'new-token' }, { headers: { 'set-auth-token': 'new-token' } })
    if (path.endsWith('/sign-out')) return Response.json({ success: true })
    return new Response('not found', { status: 404 })
  }) as typeof fetch
}

describe('the app sign-in', () => {
  test('signs in by username, keeps the token in secure storage and sends it with RPC calls', async () => {
    const seen: { url: string; init: RequestInit }[] = []
    const storage = memoryStorage()
    let meCalls = 0
    const auth = createAppAuth({
      origin: ORIGIN,
      storage,
      tokenKey: 'app.session',
      fetchMe: async () => {
        meCalls++
        // The RPC client sends authHeaders() with every call: the session's token by now.
        expect(authHeaders()).toEqual({ authorization: 'Bearer session-token' })
        return USER
      },
      fetch: fakeServer(seen),
    })
    expect(authHeaders()).toEqual({})
    expect(await auth.signIn('maria', 'right-password-1234')).toEqual({ ok: true })
    expect(auth.getSession()).toEqual({ status: 'in', user: USER })
    expect(storage.items.get('app.session')).toBe('session-token')
    expect(meCalls).toBe(1)
    // Better Auth checks the origin of every sign-in.
    expect(new Headers(seen[0]!.init.headers).get('origin')).toBe(ORIGIN)

    await auth.signOut()
    expect(auth.getSession()).toEqual({ status: 'out' })
    expect(storage.items.has('app.session')).toBe(false)
    expect(authHeaders()).toEqual({})
  })

  test('a wrong password comes back as a code the app words', async () => {
    const auth = createAppAuth({
      origin: ORIGIN,
      storage: memoryStorage(),
      tokenKey: 'app.session',
      fetchMe: async () => USER,
      fetch: fakeServer([]),
    })
    const result = await auth.signIn('maria', 'wrong')
    expect(result).toEqual({ ok: false, code: 'INVALID_USERNAME_OR_PASSWORD' })
    const code = result.ok ? '' : result.code
    expect(authMessage(accountsTranslatorFor('en'), code, ORIGIN)).toBe('Wrong username, email or password.')
    expect(authMessage(accountsTranslatorFor('fr'), code, ORIGIN)).toBe(accountsFr.errors.INVALID_USERNAME_OR_PASSWORD)
    expect(authMessage(accountsTranslatorFor('en'), 'NETWORK', ORIGIN)).toContain(ORIGIN)
    expect(authMessage(accountsTranslatorFor('es'), 'GOOGLE_FAILED', ORIGIN)).toBe(accountsEs.app.googleFailed)
  })

  test('creating an account without an email works without a global crypto, as on Hermes', async () => {
    const seen: { url: string; init: RequestInit }[] = []
    const saved = Object.getOwnPropertyDescriptor(globalThis, 'crypto')!
    Object.defineProperty(globalThis, 'crypto', { value: undefined, configurable: true, writable: true })
    try {
      const auth = createAppAuth({
        origin: ORIGIN,
        storage: memoryStorage(),
        tokenKey: 'app.session',
        fetchMe: async () => USER,
        randomId: () => 'abcd-1234',
        fetch: fakeServer(seen),
      })
      expect(await auth.signUp({ username: 'maria', password: 'right-password-1234' })).toEqual({ ok: true })
      expect(JSON.parse(String(seen[0]!.init.body))).toMatchObject({ username: 'maria', email: 'abcd1234@users.invalid' })
    } finally {
      Object.defineProperty(globalThis, 'crypto', saved)
    }
  })

  test('a saved token that the server no longer accepts signs the person out on launch', async () => {
    const storage = memoryStorage()
    storage.items.set('app.session', 'old-token')
    const auth = createAppAuth({
      origin: ORIGIN,
      storage,
      tokenKey: 'app.session',
      fetchMe: async () => {
        throw Object.assign(new Error('Unauthorized'), { code: 'UNAUTHORIZED' })
      },
      fetch: fakeServer([]),
    })
    await auth.restore()
    expect(auth.getSession()).toEqual({ status: 'out' })
    expect(storage.items.has('app.session')).toBe(false)
  })
})
