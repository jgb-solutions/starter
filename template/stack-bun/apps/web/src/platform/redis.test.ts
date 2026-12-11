import { expect, test } from 'bun:test'
import { soft, underLimit } from './redis'

// No Dragonfly in CI: the site must keep working without it.

test('a failed command falls back instead of throwing', async () => {
  const value = await soft('test', () => Promise.reject(new Error('down')), 'fallback')
  expect(value).toBe('fallback')
})

test('limits fail open while Dragonfly is unreachable', async () => {
  expect(await underLimit('test', 'someone', 1, 60)).toBe(true)
})
