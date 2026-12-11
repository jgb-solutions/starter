import { os } from '../os'

/** Workers KV through the `KV` binding (packages/core/src/worker/kv/contract.ts). */
export const kv = {
  get: os.kv.get.handler(async ({ input, context, errors }) => {
    const store = context.env.KV
    if (!store) throw errors.NOT_SET_UP({ data: { binding: 'KV' } })
    return { value: await store.get(input.key) }
  }),
  put: os.kv.put.handler(async ({ input, context, errors }) => {
    const store = context.env.KV
    if (!store) throw errors.NOT_SET_UP({ data: { binding: 'KV' } })
    await store.put(input.key, input.value, input.ttl ? { expirationTtl: input.ttl } : undefined)
    return { ok: true as const }
  }),
}
