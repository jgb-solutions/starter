import { describe, expect, test } from 'bun:test'
import { shareCardResponse } from './share-cards'

const size = async (response: Response) => {
  const png = new DataView(await response.arrayBuffer())
  return [png.getUint32(16), png.getUint32(20)]
}

describe('share cards', () => {
  test('a known card is a 1200×630 PNG, cached for a year', async () => {
    const response = await shareCardResponse({ locale: 'fr', template: 'page', slug: 'home.png' })
    expect(response.headers.get('content-type')).toBe('image/png')
    expect(response.headers.get('cache-control')).toBe('public, max-age=31536000, immutable')
    expect(await size(response)).toEqual([1200, 630])
  })

  test('anything unknown gets the default card, cached for an hour only', async () => {
    for (const params of [
      { locale: 'en', template: 'page', slug: 'nothing-here.png' },
      { locale: 'en', template: 'no-such-template', slug: 'home.png' },
      { locale: 'xx', template: 'page', slug: 'home.png' },
      { locale: 'en', template: 'page', slug: 'home' },
    ]) {
      const response = await shareCardResponse(params)
      expect(response.status).toBe(200)
      expect(response.headers.get('cache-control')).toBe('public, max-age=3600')
      expect(await size(response)).toEqual([1200, 630])
    }
  })
})
