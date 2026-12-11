import { describe, expect, it } from 'bun:test'
import { pageCount, pageParam, pageWindow } from './pagination'

describe('pageParam', () => {
  it('keeps whole pages from 2 up', () => {
    expect(pageParam('2')).toBe(2)
    expect(pageParam(14)).toBe(14)
  })

  it('drops page 1 and anything that is not a page', () => {
    for (const bad of ['1', 1, '0', '-3', '2.5', 2.5, 'abc', '', undefined, null, '1e3', '99999999999999999999']) {
      expect(pageParam(bad)).toBeUndefined()
    }
  })
})

describe('pageCount and pageWindow', () => {
  it('counts pages, with one page for an empty list', () => {
    expect(pageCount(0, 24)).toBe(1)
    expect(pageCount(24, 24)).toBe(1)
    expect(pageCount(25, 24)).toBe(2)
  })

  it('gives each page its rows', () => {
    expect(pageWindow(undefined, 24)).toEqual({ limit: 24, offset: 0 })
    expect(pageWindow(3, 24)).toEqual({ limit: 24, offset: 48 })
  })
})
