import { expect, test } from 'bun:test'
import * as z from 'zod'
import { type Fetcher, fromSource, type RateLimit, type SourceErrors, USER_AGENT } from './source'

class Typed extends Error {
  constructor(
    readonly code: string,
    readonly data: unknown,
  ) {
    super(code)
  }
}
const errors: SourceErrors = {
  UPSTREAM: ({ data }) => new Typed('UPSTREAM', data),
  BAD_ANSWER: ({ data }) => new Typed('BAD_ANSWER', data),
}
const schema = z.looseObject({ id: z.number() })
const url = new URL('https://api.example.com/v1/items/1')

/** A stand-in source: answers in order, and records what it was sent. */
function source(...answers: Response[]) {
  const sent: { url: string; headers: Headers }[] = []
  const fetcher: Fetcher = async (target, init) => {
    sent.push({ url: target.toString(), headers: new Headers(init.headers) })
    return answers.shift() ?? new Response('no more answers', { status: 500 })
  }
  return { fetcher, sent }
}
const json = (body: unknown, init: ResponseInit = {}) => Response.json(body, init)
const failure = async (promise: Promise<unknown>) => {
  try {
    await promise
  } catch (error) {
    if (error instanceof Typed) return { code: error.code, data: error.data }
    throw error
  }
  throw new Error('expected a typed error')
}

test('returns the checked answer, keeping fields the schema does not name', async () => {
  const { fetcher } = source(json({ id: 1, title: 'kept' }))
  expect(await fromSource(fetcher, errors, { url }, schema)).toEqual({ id: 1, title: 'kept' })
})

test('sends our User-Agent and only the headers the procedure gives', async () => {
  const { fetcher, sent } = source(json({ id: 1 }))
  await fromSource(fetcher, errors, { url, headers: { authorization: 'Bearer source-token' } }, schema)
  expect(sent[0]?.headers.get('user-agent')).toBe(USER_AGENT)
  expect(USER_AGENT).toMatch(/^[A-Za-z0-9.-]+\/1\.0 \(\+https?:\/\/\S+\)$/)
  expect(sent[0]?.headers.get('authorization')).toBe('Bearer source-token')
  expect(sent[0]?.headers.get('accept')).toBe('application/json')
  expect(sent[0]?.headers.get('cookie')).toBeNull()
})

test('an error status comes back as UPSTREAM, with Retry-After', async () => {
  const { fetcher } = source(new Response('slow down', { status: 429, headers: { 'retry-after': '30' } }))
  expect(await failure(fromSource(fetcher, errors, { url }, schema))).toEqual({
    code: 'UPSTREAM',
    data: { status: 429, retryAfter: '30' },
  })
})

test('HTML or the wrong shape comes back as BAD_ANSWER', async () => {
  const html = source(new Response('<html>maintenance</html>', { headers: { 'content-type': 'text/html' } }))
  expect((await failure(fromSource(html.fetcher, errors, { url }, schema))).code).toBe('BAD_ANSWER')
  const wrong = source(json({ id: 'not a number' }))
  expect((await failure(fromSource(wrong.fetcher, errors, { url }, schema))).code).toBe('BAD_ANSWER')
})

test('follows one redirect on the same host only', async () => {
  const same = source(new Response(null, { status: 301, headers: { location: '/v1/items/2' } }), json({ id: 2 }))
  expect(await fromSource(same.fetcher, errors, { url }, schema)).toEqual({ id: 2 })
  expect(same.sent.map((s) => s.url)).toEqual([url.toString(), 'https://api.example.com/v1/items/2'])

  const other = source(new Response(null, { status: 302, headers: { location: 'https://evil.example/x' } }))
  expect((await failure(fromSource(other.fetcher, errors, { url }, schema))).data).toEqual({ status: 302, retryAfter: null })
  expect(other.sent).toHaveLength(1)
})

test("a source's rate limit stops the call before it is made", async () => {
  const { fetcher, sent } = source(json({ id: 1 }))
  const limit: RateLimit = { limit: async () => ({ success: false }) }
  expect((await failure(fromSource(fetcher, errors, { url, limit }, schema))).data).toEqual({ status: 429, retryAfter: '10' })
  expect(sent).toHaveLength(0)
})

test('plain http is refused', async () => {
  const { fetcher } = source(json({ id: 1 }))
  expect(fromSource(fetcher, errors, { url: new URL('http://api.example.com/') }, schema)).rejects.toThrow('https only')
})
