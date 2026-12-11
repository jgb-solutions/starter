import { describe, expect, it } from 'bun:test'
import { accessHeaders, envelopeUrl, forwardEnvelope, MAX_ENVELOPE_BYTES, parseDsn } from './error-tunnel'

const SERVER_DSN = 'https://abc123@errors.example.internal:8445/7'
const BROWSER_DSN = 'https://abc123@errors.example.com/7'

const envelope = (dsn: string) =>
  `${JSON.stringify({ event_id: 'e1', dsn })}\n${JSON.stringify({ type: 'event' })}\n${JSON.stringify({ message: 'boom' })}\n`

const post = (body: string) => new Request('https://app.example.com/api/errors', { method: 'POST', body })

type Call = { url: string; init: RequestInit }
function fakeFetch(response = new Response('{}', { status: 200 })) {
  const calls: Call[] = []
  const fetcher = async (url: string, init: RequestInit) => {
    calls.push({ url, init })
    return response
  }
  return { calls, fetcher }
}

describe('parseDsn', () => {
  it('splits a DSN into origin, key and project', () => {
    expect(parseDsn(SERVER_DSN)).toEqual({ origin: 'https://errors.example.internal:8445', key: 'abc123', projectId: '7' })
    expect(parseDsn('https://k@host.example/sub/path/12')).toEqual({ origin: 'https://host.example/sub/path', key: 'k', projectId: '12' })
  })

  it('rejects what is not a DSN', () => {
    expect(parseDsn(undefined)).toBeNull()
    expect(parseDsn('')).toBeNull()
    expect(parseDsn('https://host.example/7')).toBeNull()
    expect(parseDsn('https://k@host.example/')).toBeNull()
    expect(parseDsn('not a url')).toBeNull()
  })

  it('builds the envelope URL', () => {
    const dsn = parseDsn(SERVER_DSN)
    if (!dsn) throw new Error('bad DSN')
    expect(envelopeUrl(dsn)).toBe('https://errors.example.internal:8445/api/7/envelope/')
  })
})

describe('accessHeaders', () => {
  it('needs both parts', () => {
    expect(accessHeaders('id', 'secret')).toEqual({ 'CF-Access-Client-Id': 'id', 'CF-Access-Client-Secret': 'secret' })
    expect(accessHeaders('id', undefined)).toEqual({})
    expect(accessHeaders(undefined, undefined)).toEqual({})
  })
})

describe('forwardEnvelope', () => {
  it('forwards our envelope to the server DSN host, with the key and extra headers', async () => {
    const { calls, fetcher } = fakeFetch()
    const res = await forwardEnvelope(post(envelope(BROWSER_DSN)), { dsn: SERVER_DSN, headers: { 'CF-Access-Client-Id': 'id' } }, fetcher)
    expect(res.status).toBe(200)
    expect(calls).toHaveLength(1)
    expect(calls[0].url).toBe('https://errors.example.internal:8445/api/7/envelope/')
    const headers = new Headers(calls[0].init.headers)
    expect(headers.get('x-sentry-auth')).toContain('sentry_key=abc123')
    expect(headers.get('content-type')).toBe('application/x-sentry-envelope')
    expect(headers.get('cf-access-client-id')).toBe('id')
    // Nothing about the visitor is passed on.
    expect(headers.get('x-forwarded-for')).toBeNull()
    expect(headers.get('cookie')).toBeNull()
  })

  it('is off without a DSN', async () => {
    const { calls, fetcher } = fakeFetch()
    expect((await forwardEnvelope(post(envelope(BROWSER_DSN)), { dsn: undefined }, fetcher)).status).toBe(404)
    expect(calls).toHaveLength(0)
  })

  it('refuses envelopes for another project or key (no open proxy)', async () => {
    const { calls, fetcher } = fakeFetch()
    for (const dsn of ['https://other@errors.example.com/7', 'https://abc123@errors.example.com/8', 'https://abc123@evil.example/9']) {
      expect((await forwardEnvelope(post(envelope(dsn)), { dsn: SERVER_DSN }, fetcher)).status).toBe(400)
    }
    expect((await forwardEnvelope(post('not an envelope'), { dsn: SERVER_DSN }, fetcher)).status).toBe(400)
    expect(calls).toHaveLength(0)
  })

  it('refuses envelopes that are too big', async () => {
    const { calls, fetcher } = fakeFetch()
    const big = envelope(BROWSER_DSN) + 'x'.repeat(MAX_ENVELOPE_BYTES)
    expect((await forwardEnvelope(post(big), { dsn: SERVER_DSN }, fetcher)).status).toBe(413)
    expect(calls).toHaveLength(0)
  })

  it("passes back the tracker's rate limits, and 502 when it is down", async () => {
    const limited = fakeFetch(new Response('', { status: 429, headers: { 'retry-after': '60' } }))
    const res = await forwardEnvelope(post(envelope(BROWSER_DSN)), { dsn: SERVER_DSN }, limited.fetcher)
    expect(res.status).toBe(429)
    expect(res.headers.get('retry-after')).toBe('60')

    const down = async () => {
      throw new Error('connect ECONNREFUSED')
    }
    expect((await forwardEnvelope(post(envelope(BROWSER_DSN)), { dsn: SERVER_DSN }, down)).status).toBe(502)
  })
})
