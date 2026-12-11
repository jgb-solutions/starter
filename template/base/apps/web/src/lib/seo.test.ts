import { describe, expect, it } from 'bun:test'
import { OG_LOCALE } from '@__APP_SLUG__/core/i18n'
import { LOCALES } from '@__APP_SLUG__/core/locales'
import { seo, shareImagePath } from './seo'

const content = (tags: ReturnType<typeof seo>, key: string) =>
  tags.meta
    .filter((tag) => ('property' in tag && tag.property === key) || ('name' in tag && tag.name === key))
    .map((tag) => ('content' in tag ? tag.content : undefined))

describe('seo share tags', () => {
  it('shares the card in the page language', () => {
    expect(shareImagePath('/og/{locale}/home.jpg', 'fr')).toBe('/og/fr/home.jpg')
    expect(shareImagePath('/photos/plain.jpg', 'es')).toBe('/photos/plain.jpg')
    for (const locale of LOCALES) {
      const tags = seo({ title: 'Pricing', description: 'Plans and prices.', path: '/pricing', locale, image: '/og/{locale}/pricing.jpg' })
      const [image] = content(tags, 'og:image')
      expect(image).toEndWith(`/og/${locale}/pricing.jpg`)
      expect(content(tags, 'twitter:image')).toEqual([image])
    }
  })

  it('names the page language and the others for link previews', () => {
    const tags = seo({ title: 'Pricing', description: 'Plans and prices.', path: '/pricing', locale: 'es' })
    expect(content(tags, 'og:locale')).toEqual([OG_LOCALE.es])
    expect(content(tags, 'og:locale:alternate').sort()).toEqual(
      LOCALES.filter((locale) => locale !== 'es')
        .map((locale) => OG_LOCALE[locale])
        .sort(),
    )
  })
})
