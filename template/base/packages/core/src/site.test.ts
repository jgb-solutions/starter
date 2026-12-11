import { describe, expect, it } from 'bun:test'
import { SITE, absoluteUrl } from './site'

describe('absoluteUrl', () => {
  it('joins a path to the site URL', () => {
    expect(absoluteUrl('/')).toBe(`${SITE.url}/`)
    expect(absoluteUrl('tv')).toBe(`${SITE.url}/tv`)
  })
  it('encodes spaces and accents the same way whether or not the path is already encoded', () => {
    expect(absoluteUrl('/radio/genre/easy listening')).toBe(`${SITE.url}/radio/genre/easy%20listening`)
    expect(absoluteUrl('/radio/genre/easy%20listening')).toBe(`${SITE.url}/radio/genre/easy%20listening`)
    expect(absoluteUrl('/radio/genre/música')).toBe(absoluteUrl(`/radio/genre/${encodeURIComponent('música')}`))
  })
})
