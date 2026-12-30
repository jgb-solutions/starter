/**
 * The try counter on a real SQLite file (TanStack-on-Bun; D1 runs the same SQL), and the website's forms
 * against the real Better Auth setup.
 */
import { afterAll, afterEach, describe, expect, setSystemTime, spyOn, test } from 'bun:test'
import { rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { openDatabase } from '@/db'
import { attempt } from '@/db/auth-schema'
import { ACCOUNT_RULE, attemptLimits, finishedAttempts, SHARE_RULE } from './limits'

const file = join(tmpdir(), `attempts-${crypto.randomUUID()}.sqlite`)
const db = openDatabase(file, 'drizzle')
const rule = { window: 60, max: 3 }
let clock = 1_000_000

/** One server instance: its own connection to the same database. */
const instance = (database = db) => attemptLimits({ db: async () => database, secret: () => 'test secret', now: () => clock })
const rows = () => db.select().from(attempt).all()

afterEach(() => {
  db.delete(attempt).run()
  setSystemTime()
})
afterAll(() => {
  for (const suffix of ['', '-wal', '-shm']) rmSync(file + suffix, { force: true })
})

describe('the try counter', () => {
  test('refuses over the limit until the window ends', async () => {
    const { storage } = instance()
    for (let i = 0; i < rule.max; i++) expect((await storage.consume('a', rule)).allowed).toBe(true)
    expect(await storage.consume('a', rule)).toEqual({ allowed: false, retryAfter: 60 })
    clock += 59_000
    expect(await storage.consume('a', rule)).toEqual({ allowed: false, retryAfter: 1 })
    clock += 1_000
    expect((await storage.consume('a', rule)).allowed).toBe(true)
  })

  test('two instances on one database count together', async () => {
    const one = instance()
    const two = instance(openDatabase(file, 'drizzle'))
    const answers = await Promise.all([one, two, one, two, one].map((limits) => limits.storage.consume('a', rule)))
    expect(answers.filter((answer) => answer.allowed)).toHaveLength(rule.max)
  })

  test('a clock that jumps back never makes the wait longer than a window', async () => {
    const { storage } = instance()
    for (let i = 0; i <= rule.max; i++) await storage.consume('a', rule)
    clock -= 3_600_000
    expect((await storage.consume('a', rule)).retryAfter).toBe(rule.window)
    clock += 3_600_000
  })

  test('stores neither the address nor the name, and deletes finished counts', async () => {
    const { storage } = instance()
    await storage.consume('203.0.113.5|/sign-in/username', rule)
    await storage.consume('login:marie|/sign-in', rule)
    expect(JSON.stringify(rows())).not.toMatch(/203\.0\.113\.5|marie|sign-in/)
    clock += 3_600_000
    await storage.consume('b', rule)
    expect(rows()).toHaveLength(1)
  })

  test('one account name has its own, short rule', async () => {
    const { storage } = instance()
    const kits = { window: 900, max: 30 }
    for (let i = 0; i < ACCOUNT_RULE.max; i++) expect((await storage.consume('login:x|/sign-in', kits)).allowed).toBe(true)
    expect(await storage.consume('login:x|/sign-in', kits)).toEqual({ allowed: false, retryAfter: ACCOUNT_RULE.window })
  })

  test('one address alone never spends all of an account’s tries', async () => {
    const limits = instance()
    const from = (address: string) =>
      limits.during(
        { marked: false, address },
        () => false,
        () => limits.storage.consume('login:x|/sign-in', rule),
      )
    for (let i = 0; i < SHARE_RULE.max; i++) expect((await from('203.0.113.5')).allowed).toBe(true)
    for (let i = 0; i < 20; i++) expect((await from('203.0.113.5')).allowed).toBe(false)
    expect((await from('203.0.113.6')).allowed).toBe(true)
  })

  test('a right password gives its tries back, a wrong one keeps them', async () => {
    const limits = instance()
    const tryOnce = (right: boolean) =>
      limits.during(
        { marked: false, address: null },
        (ok: boolean) => ok,
        async () => ((await limits.storage.consume('a', rule)).allowed ? right : false),
      )
    for (let i = 0; i < 10; i++) expect(await tryOnce(true)).toBe(true)
    for (let i = 0; i < rule.max; i++) await tryOnce(false)
    expect((await limits.storage.consume('a', rule)).allowed).toBe(false)
  })

  test('refuses when the database cannot be written', async () => {
    const closed = openDatabase(':memory:', 'drizzle')
    closed.$client.close()
    await expect(instance(closed).storage.consume('a', rule)).rejects.toThrow()
  })

  test('every query is answered from an index', () => {
    const upkeep = finishedAttempts(db, clock).toSQL()
    const plans = [upkeep, { sql: 'UPDATE attempt SET count = count - 1 WHERE key = ? AND count > 0', params: ['a'] }].map(
      ({ sql, params }) =>
        (db.$client.query(`EXPLAIN QUERY PLAN ${sql}`).all(...(params as (string | number)[])) as { detail: string }[])
          .map((row) => row.detail)
          .join(' | '),
    )
    for (const plan of plans) {
      expect(plan).toContain('SEARCH attempt')
      expect(plan).not.toMatch(/SCAN attempt|TEMP B-TREE/)
    }
  })
})

describe("the website's forms", async () => {
  Object.assign(process.env, { DATABASE_PATH: ':memory:', BETTER_AUTH_SECRET: 'a test secret, long enough to be one' })
  const { formAccounts } = await import('./forms')
  const signIn = (login: string, address: string) =>
    formAccounts(new Headers(), address).signIn({ login, password: 'not-the-right-password' })

  test('one address runs out, whatever names it tries', async () => {
    const codes: string[] = []
    for (let i = 0; i < 11; i++) {
      const result = await signIn(`name${i}`, '203.0.113.5')
      codes.push(result.ok ? 'ok' : result.code)
    }
    expect(codes.slice(0, 10)).not.toContain('TOO_MANY_REQUESTS')
    expect(codes[10]).toBe('TOO_MANY_REQUESTS')
  })

  test('one name runs out across addresses, for a few minutes only', async () => {
    const started = Date.now()
    for (let i = 0; i < ACCOUNT_RULE.max; i++)
      expect(await signIn('marie', `198.51.100.${i}`)).toMatchObject({ code: 'INVALID_USERNAME_OR_PASSWORD' })
    expect(await signIn('Marie', '203.0.113.77')).toMatchObject({ code: 'TOO_MANY_REQUESTS' })
    setSystemTime(new Date(started + ACCOUNT_RULE.window * 1000 + 60_000))
    expect(await signIn('marie', '203.0.113.77')).toMatchObject({ code: 'INVALID_USERNAME_OR_PASSWORD' })
  })

  test('a session never keeps where or with what someone signed in', async () => {
    const { getAuth } = await import('./auth')
    const { internalAdapter } = await (await getAuth()).$context
    const headers = new Headers({ 'user-agent': 'Someone’s browser' })
    expect(await formAccounts(headers, '203.0.113.90').signUp({ username: 'nadia', password: 'a long enough password' })).toMatchObject({
      ok: true,
    })
    const [person] = await internalAdapter.listUsers()
    const [session] = person ? await internalAdapter.listSessions(person.id) : []
    expect(session).toMatchObject({ ipAddress: null, userAgent: null })
  })

  test('no password is checked when the try cannot be counted', async () => {
    const { attempts, getAuth } = await import('./auth')
    const { password } = await (await getAuth()).$context
    const verify = spyOn(password, 'verify')
    const consume = spyOn(attempts.storage, 'consume').mockRejectedValue(new Error('disk full'))
    try {
      await expect(signIn('marie', '203.0.113.80')).rejects.toThrow()
      expect(verify).not.toHaveBeenCalled()
    } finally {
      consume.mockRestore()
      verify.mockRestore()
    }
  })
})
