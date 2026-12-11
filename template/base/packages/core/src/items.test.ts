import { describe, expect, it } from 'bun:test'
import { NewItemSchema } from './items'

describe('NewItemSchema', () => {
  it('trims the name', () => {
    expect(NewItemSchema.parse({ name: '  Milk ' })).toEqual({ name: 'Milk' })
  })

  it('rejects a missing or blank name with a readable message', () => {
    for (const input of [{}, { name: '   ' }, null]) {
      const result = NewItemSchema.safeParse(input)
      expect(result.success).toBe(false)
      expect(result.error?.issues[0].message).toBe('A name is required.')
    }
  })

  it('rejects a name that is too long', () => {
    expect(NewItemSchema.safeParse({ name: 'x'.repeat(101) }).success).toBe(false)
  })
})
