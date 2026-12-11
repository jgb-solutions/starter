import { createWorkerClient } from '@__APP_SLUG__/core/worker/client'
import { isDefinedError, safe } from '@orpc/client'
import { expect, test } from 'bun:test'
import { route } from '../index'
import type { KvStore, WorkerEnv } from '../os'

/** An in-memory stand-in for the KV binding, recording each write's options. */
function memoryKv() {
  const values = new Map<string, string>()
  const writes: { key: string; options?: { expirationTtl?: number } }[] = []
  const store: KvStore = {
    get: async (key) => values.get(key) ?? null,
    put: async (key, value, options) => {
      values.set(key, value)
      writes.push({ key, options })
    },
  }
  return { store, writes }
}

const clientFor = (env: WorkerEnv) =>
  createWorkerClient({ url: 'https://worker.test/', secret: 'test-secret', fetch: (request) => route(request, env) })

test('kv.put then kv.get, through the typed client', async () => {
  const { store, writes } = memoryKv()
  const worker = clientFor({ WORKER_SECRET: 'test-secret', KV: store })
  expect(await worker.kv.get({ key: 'settings:home' })).toEqual({ value: null })
  expect(await worker.kv.put({ key: 'settings:home', value: '{"hero":"new"}', ttl: 3600 })).toEqual({ ok: true })
  expect(await worker.kv.get({ key: 'settings:home' })).toEqual({ value: '{"hero":"new"}' })
  expect(writes).toEqual([{ key: 'settings:home', options: { expirationTtl: 3600 } }])
})

test('without the KV binding, the kv procedures answer NOT_SET_UP', async () => {
  const [error] = await safe(clientFor({ WORKER_SECRET: 'test-secret' }).kv.get({ key: 'a' }))
  expect(isDefinedError(error) && error.code).toBe('NOT_SET_UP')
  expect(isDefinedError(error) && error.data).toEqual({ binding: 'KV' })
})

test('keys and TTLs are checked before KV is touched', async () => {
  const { store, writes } = memoryKv()
  const worker = clientFor({ WORKER_SECRET: 'test-secret', KV: store })
  expect((await safe(worker.kv.get({ key: 'has space' })))[0]).toBeTruthy()
  expect((await safe(worker.kv.put({ key: 'a', value: 'b', ttl: 10 })))[0]).toBeTruthy()
  expect(writes).toEqual([])
})
