import { expect, test } from 'bun:test'
import { ORPCError } from '@orpc/server'
import { forThePage, forTheLog, isFault, ValidationError } from './errors'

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

test('the log gets what happened, where and why, never what people gave us', () => {
  const input = Object.assign(new Error('Output did not pass'), { code: 'INVALID', data: { email: 'maria@example.com' } })
  const query = new Error('Failed query: insert into "user" values (?)\nparams: maria@example.com', { cause: input })
  const text = forTheLog(new ORPCError('INTERNAL_SERVER_ERROR', { cause: query, data: { email: 'maria@example.com' } }))
  for (const part of ['(INTERNAL_SERVER_ERROR)', 'because of Error: Failed query: insert into "user" values (?)', 'errors.test.ts'])
    expect(text).toContain(part)
  expect(text).toContain('because of Error (INVALID): Output did not pass')
  expect(text).not.toContain('maria')
  expect([forTheLog('gone'), forTheLog(null), forTheLog(7)]).toEqual(['gone', 'a thrown object', 'a thrown number'])
})
