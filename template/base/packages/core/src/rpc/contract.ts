import { oc } from '@orpc/contract'
import { ItemIdSchema, ItemListSchema, NewItemSchema } from '../items'

/**
 * The RPC contract (oRPC v2, contract-first): every procedure the mobile app (or any other client)
 * can call, with its input and output schemas. The server implements it in
 * apps/web/src/server/rpc/router.ts; clients get full types from it through ./client.ts, without
 * importing any server code.
 *
 * Always declare .output (otherwise clients see `unknown`). Released app versions keep calling
 * these procedures: extend inputs and outputs, never change or remove them; add new procedures for
 * new needs.
 */
export const contract = {
  items: {
    list: oc.output(ItemListSchema),
    add: oc.input(NewItemSchema).output(ItemIdSchema),
  },
}
