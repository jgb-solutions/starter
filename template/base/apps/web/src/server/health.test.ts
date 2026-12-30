import { expect, test } from 'bun:test'
import { checkHealth, DETAIL_CACHE_MS, healthHandler, sameToken } from './health'

const fine = async () => undefined
const broken = async () => {
  throw new Error('connection refused')
}
/** The names in a health answer's `checks` (the body is untyped JSON on Workers). */
function checkNames(body: unknown): string[] {
  if (!body || typeof body !== 'object' || !('checks' in body)) return []
  const { checks } = body
  return checks && typeof checks === 'object' ? Object.keys(checks) : []
}

const request = (token?: string) => new Request('http://localhost/api/health', token ? { headers: { 'x-health-token': token } } : {})

test('a required probe failing makes it not ok; an optional one only degraded', async () => {
  expect(await checkHealth({ database: fine, dragonfly: broken }, ['database'])).toMatchObject({ ok: true, degraded: true })
  expect(await checkHealth({ database: broken, dragonfly: fine }, ['database'])).toMatchObject({ ok: false, degraded: false })
  expect(await checkHealth({}, [])).toMatchObject({ ok: true, degraded: false })
})

test('a failed query’s values stay out of the detail', async () => {
  const failed = async () => {
    throw new Error('Failed query: select ?\nparams: maria@example.com')
  }
  expect((await checkHealth({ database: failed }, ['database'])).checks.database?.error).toBe('Error: Failed query: select ?')
})

test('a probe that hangs times out', async () => {
  const health = await checkHealth({ database: () => new Promise(() => undefined) }, ['database'], { timeoutMs: 20 })
  expect(health.checks.database).toMatchObject({ ok: false, error: 'Error: timed out' })
})

test('the public answer is ok and the commit, from the required probes alone', async () => {
  let optionalCalls = 0
  const handle = healthHandler({
    probes: { database: fine, dragonfly: async () => void optionalCalls++ },
    required: ['database'],
    token: 'secret-token',
    version: 'abc123',
  })
  for (const answer of [await handle(request()), await handle(request('wrong'))]) {
    expect(answer.status).toBe(200)
    expect(answer.headers.get('cache-control')).toBe('no-store')
    expect(await answer.json()).toEqual({ ok: true, commit: null })
  }
  expect(optionalCalls).toBe(0)
})

test('the public answer is 503 when the database is down', async () => {
  const handle = healthHandler({ probes: { database: broken }, required: ['database'], token: undefined, version: null })
  const answer = await handle(request())
  expect(answer.status).toBe(503)
  expect(await answer.json()).toEqual({ ok: false, commit: null })
})

test('the token gets every check and the release, cached for a while', async () => {
  let now = 0
  let probes = 0
  const handle = healthHandler({
    probes: { database: fine, dragonfly: async () => void probes++ },
    required: ['database'],
    token: 'secret-token',
    version: 'abc123',
    now: () => now,
  })
  const answer = await handle(request('secret-token'))
  expect(answer.status).toBe(200)
  const body = await answer.json()
  expect(body).toMatchObject({ ok: true, degraded: false, version: 'abc123' })
  expect(checkNames(body)).toEqual(['database', 'dragonfly'])
  await handle(request('secret-token'))
  expect(probes).toBe(1)
  now += DETAIL_CACHE_MS + 1
  await handle(request('secret-token'))
  expect(probes).toBe(2)
})

test('without HEALTH_TOKEN set, no header unlocks the detail', async () => {
  const handle = healthHandler({ probes: { database: fine }, required: ['database'], token: undefined, version: 'abc123' })
  expect(await (await handle(request('anything'))).json()).toEqual({ ok: true, commit: null })
})

test('sameToken compares exactly', async () => {
  expect(await sameToken('a-token', 'a-token')).toBe(true)
  expect(await sameToken('a-token', 'a-tokeN')).toBe(false)
  expect(await sameToken('', 'a-token')).toBe(false)
})

test('the public answer names the commit of the running build', async () => {
  const handle = healthHandler({ probes: { database: fine }, required: ['database'], token: undefined, version: 'v1', commit: 'abc123' })
  expect(await (await handle(request())).json()).toEqual({ ok: true, commit: 'abc123' })
})
