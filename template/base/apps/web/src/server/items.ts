import { NewItemSchema } from '@__APP_SLUG__/core/items'
import { createServerFn } from '@tanstack/react-start'
import { getDb } from '@/db'
import { ValidationError } from './errors'
import * as items from './services/items'

/**
 * The website's door to the items feature: server functions the pages call directly (typed end to
 * end by TanStack Start). They hold no logic of their own; it lives in services/items.ts, shared
 * with the RPC router.
 */

export const listItems = createServerFn({ method: 'GET' }).handler(async () => items.listItems(await getDb()))

/** Input is validated with the shared schema; `data` is typed as NewItem in the handler. */
export const addItem = createServerFn({ method: 'POST' })
  .validator((input: unknown) => {
    const parsed = NewItemSchema.safeParse(input)
    if (!parsed.success) throw new ValidationError(parsed.error.issues[0]?.message ?? 'Invalid input.')
    return parsed.data
  })
  .handler(async ({ data }) => items.addItem(await getDb(), data))
