import { expect, test } from 'bun:test'
import { ORPCError } from '@orpc/server'
import { forThePage, isFault, ValidationError } from './errors'

const said = (error: unknown) => (error instanceof Error ? error.message : String(error))

test('a page hears our own words for bad input and refusals, and one plain sentence for the rest', () => {
  for (const error of [new ValidationError('A name is required.'), new ORPCError('NOT_FOUND', { message: 'No such item.' })]) {
    expect(isFault(error)).toBe(false)
    expect(forThePage(error)).toBe(error)
  }
  for (const error of [
    new Error('no such table: items'),
    new ORPCError('INTERNAL_SERVER_ERROR', { message: 'no such table' }),
    'gone',
    null,
  ]) {
    expect(isFault(error)).toBe(true)
    expect(said(forThePage(error))).toBe('Something went wrong.')
  }
})
