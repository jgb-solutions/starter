import { expect, test } from 'bun:test'
import { workerFromEnv } from './worker'

const secret = 'x'.repeat(32)

test('names every missing setting', () => {
  expect(() => workerFromEnv({})).toThrow(/WORKER_URL, WORKER_SECRET/)
})

test('refuses a short key and a URL that is not one', () => {
  expect(() => workerFromEnv({ WORKER_URL: 'https://app-worker.example.workers.dev', WORKER_SECRET: 'short' })).toThrow(/WORKER_SECRET/)
  expect(() => workerFromEnv({ WORKER_URL: 'not a url', WORKER_SECRET: secret })).toThrow(/WORKER_URL/)
})

test('sends the key in the Authorization header only, over POST', async () => {
  const seen: Request[] = []
  const original = globalThis.fetch
  globalThis.fetch = Object.assign(
    async (input: RequestInfo | URL, init?: RequestInit) => {
      seen.push(new Request(input, init))
      return Response.json({ json: { ok: true } })
    },
    { preconnect: original.preconnect },
  )
  try {
    const client = workerFromEnv({ WORKER_URL: 'https://app-worker.example.workers.dev/', WORKER_SECRET: secret })
    // Only the request matters here; the stand-in's answer may not decode.
    await client.ping().catch(() => undefined)
  } finally {
    globalThis.fetch = original
  }
  expect(seen[0]?.method).toBe('POST')
  expect(seen[0]?.url).toBe('https://app-worker.example.workers.dev/rpc/ping')
  expect(seen[0]?.headers.get('authorization')).toBe(`Bearer ${secret}`)
})
