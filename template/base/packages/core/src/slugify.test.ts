import { describe, expect, it } from 'bun:test'
import { slugify } from './slugify'

describe('slugify', () => {
  it('lowercases, strips accents and joins words with dashes', () => {
    expect(slugify('Hello, Wörld!')).toBe('hello-world')
  })

  it('trims leading and trailing separators', () => {
    expect(slugify('  --Já vu--  ')).toBe('ja-vu')
  })

  it('returns an empty string when nothing is left', () => {
    expect(slugify('!!!')).toBe('')
  })
})
