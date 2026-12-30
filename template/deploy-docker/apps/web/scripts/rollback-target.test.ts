import { expect, test } from 'bun:test'
import { builtCommit, chooseTarget } from './rollback-target'

const [d, c, b, a] = ['d', 'c', 'b', 'a'].map((letter) => letter.repeat(40)) as [string, string, string, string]
const history = [d, c, b, a]
const registry =
  (...tags: string[]) =>
  (tag: string) =>
    tags.includes(tag)
const live = (...shas: string[]) => shas.flatMap((sha) => [sha, `live-${sha}`])

test('the default is the previous verified release, skipping ones that never went live', () => {
  // c was built (it has an image) but never passed the live check.
  expect(chooseTarget('', d, history, registry(c, ...live(a, b, d)))).toEqual({ target: b, from: d, older: true })
})

test('the default never returns to a release that was rolled back from', () => {
  expect(chooseTarget('', d, history, registry(...live(a, b, c), `bad-${c}`)).target).toBe(b)
})

test('a typed commit must be on main and verified live', () => {
  const has = registry(c, ...live(a, b), `bad-${a}`)
  expect(chooseTarget(b.slice(0, 7), d, history, has)).toMatchObject({ target: b, older: true })
  expect(chooseTarget(a, d, history, has).warning).toContain('rolled back')
  expect(() => chooseTarget(c, d, history, has)).toThrow('never confirmed live')
  expect(() => chooseTarget('e'.repeat(40), d, history, has)).toThrow('not on main')
  expect(() => chooseTarget('$(id)', d, history, has)).toThrow('hex')
})

test('refuses to guess when :latest is unknown, or nothing earlier was live', () => {
  expect(() => chooseTarget('', '', history, registry(...live(a)))).toThrow('type the commit')
  expect(() => chooseTarget('', b, history, registry(...live(b, c)))).toThrow('No earlier release')
})

test('reads the commit an image was built with', () => {
  expect(builtCommit(`{"config":{"Env":["PORT=3000","GIT_SHA=${a}"]}}`)).toBe(a)
  expect(builtCommit('{"config":{"Env":["GIT_SHA="]}}')).toBe('')
})
