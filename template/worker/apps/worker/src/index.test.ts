import { createWorkerClient } from '@__APP_SLUG__/core/worker/client'
import { safe } from '@orpc/client'
import { expect, test } from 'bun:test'
import { route } from './index'

const env = { WORKER_SECRET: 'test-secret' }
const worker = (request: Request) => route(request, env)
const client = (secret = 'test-secret') => createWorkerClient({ url: 'https://worker.test/', secret, fetch: worker })

test('ping answers through the typed client, with the right key', async () => {
  expect(await client().ping()).toEqual({ ok: true })
})

test('a wrong or missing key is refused before any procedure runs', async () => {
  const [error] = await safe(client('nope').ping())
  expect(error).toBeTruthy()
  const bare = await worker(new Request('https://worker.test/rpc/ping', { method: 'POST' }))
  expect(bare.status).toBe(403)
  const noSecret = await route(new Request('https://worker.test/rpc/ping', { method: 'POST', headers: { authorization: 'Bearer ' } }), {})
  expect(noSecret.status).toBe(403)
})

test('the key never works in the query string', async () => {
  const response = await worker(new Request('https://worker.test/rpc/ping?authorization=Bearer%20test-secret', { method: 'POST' }))
  expect(response.status).toBe(403)
})

test('anything off /rpc, or an unknown procedure, is 404', async () => {
  const auth = { authorization: 'Bearer test-secret' }
  expect((await worker(new Request('https://worker.test/api.example.com/v1', { headers: auth }))).status).toBe(404)
  expect((await worker(new Request('https://worker.test/rpc/nothing', { method: 'POST', headers: auth }))).status).toBe(404)
})

test('answers are never cached along the way', async () => {
  const response = await worker(
    new Request('https://worker.test/rpc/ping', {
      method: 'POST',
      headers: { authorization: 'Bearer test-secret', 'content-type': 'application/json' },
      body: '{}',
    }),
  )
  expect(response.status).toBe(200)
  expect(response.headers.get('cache-control')).toBe('no-store')
})
