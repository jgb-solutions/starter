import { createRpcClient, ORPCError, RPC_PATH } from '@__APP_SLUG__/core/rpc/client'
import { expect, test } from './fixtures'
import { BASE_URL } from './env'

/** The typed RPC router, called exactly like the mobile app calls it. */
const rpc = createRpcClient({ origin: BASE_URL })

test('lists and adds items over RPC', async () => {
  const name = `RPC item ${Date.now()}`
  const { id } = await rpc.items.add({ name })
  expect(typeof id).toBe('number')

  const list = await rpc.items.list()
  expect(list.latest.map((item) => item.name)).toContain(name)
})

test('rejects invalid input with a typed error', async () => {
  const error = await rpc.items.add({ name: '' }).catch((e: unknown) => e)
  expect(error).toBeInstanceOf(ORPCError)
  expect((error as ORPCError<string, unknown>).code).toBe('BAD_REQUEST')
})

test('sends cacheable reads as GET with CDN cache headers, and writes as POST', async () => {
  const list = await fetch(`${BASE_URL}${RPC_PATH}/items/list`)
  expect(list.status).toBe(200)
  expect(list.headers.get('cdn-cache-control')).toBe('max-age=60, stale-while-revalidate=60')

  // A write never answers GET.
  const add = await fetch(`${BASE_URL}${RPC_PATH}/items/add?data=${encodeURIComponent(JSON.stringify({ json: { name: 'x' } }))}`)
  expect(add.status).toBe(404)
})
