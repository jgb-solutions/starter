import { describe, expect, it } from 'bun:test'
import { ADSENSE, showsAds } from './ads'
import { SITE } from './site'

describe('showsAds', () => {
  const host = new URL(SITE.url).hostname

  it('is off without an AdSense account', () => {
    expect(ADSENSE.client).toBe('')
    expect(showsAds(host)).toBe(false)
  })

  it('shows ads on the production host only', () => {
    ADSENSE.client = 'ca-pub-0000000000000000'
    try {
      expect(showsAds(host)).toBe(true)
      for (const other of ['localhost', '127.0.0.1', `preview.${host}`]) expect(showsAds(other)).toBe(false)
    } finally {
      ADSENSE.client = ''
    }
  })
})
