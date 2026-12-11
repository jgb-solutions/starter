import * as z from 'zod'

/**
 * The example "items" feature's shared shapes and input rules, as Zod schemas. The server (its
 * service, server functions and RPC router), the pages and the mobile app all use these, so they
 * can't drift apart. Replace it with the project's real features (one file per feature).
 */

export const ITEM_NAME_MAX = 100

export const ItemSchema = z.object({ id: z.number().int(), name: z.string() })
export const ItemListSchema = z.object({ total: z.number().int(), latest: z.array(ItemSchema) })
export const NewItemSchema = z.object(
  {
    name: z
      .string('A name is required.')
      .trim()
      .min(1, 'A name is required.')
      .max(ITEM_NAME_MAX, `Keep the name under ${ITEM_NAME_MAX} characters.`),
  },
  'A name is required.',
)
export const ItemIdSchema = z.object({ id: z.number().int() })

export type Item = z.infer<typeof ItemSchema>
export type ItemList = z.infer<typeof ItemListSchema>
export type NewItem = z.infer<typeof NewItemSchema>
