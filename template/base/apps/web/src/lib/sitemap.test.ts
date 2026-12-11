import { describe, expect, it } from 'bun:test'
import { LOCALES, localizedPath } from '@__APP_SLUG__/core/locales'
import { absoluteUrl } from '@__APP_SLUG__/core/site'
import { SITEMAP_PAGES, sitemapXml } from './sitemap'

describe('sitemap', () => {
  it('gives every page a lastmod date', () => {
    for (const page of SITEMAP_PAGES) expect(page.lastmod, page.path).toMatch(/^\d{4}-\d{2}-\d{2}$/)
  })

  it('writes one <url> per page and language, each naming all its languages', () => {
    const xml = sitemapXml([{ path: '/pricing', lastmod: '2026-01-02' }])
    expect(xml.match(/<url>/g)).toHaveLength(LOCALES.length)
    for (const locale of LOCALES) {
      const url = absoluteUrl(localizedPath('/pricing', locale))
      expect(xml).toContain(`<url><loc>${url}</loc><lastmod>2026-01-02</lastmod>`)
      expect(xml).toContain(`<xhtml:link rel="alternate" hreflang="${locale}" href="${url}"/>`)
    }
    expect(xml).toContain(`hreflang="x-default" href="${absoluteUrl('/pricing')}"`)
  })

  it('puts English at the plain address and the others under their code', () => {
    const xml = sitemapXml([{ path: '/', lastmod: '2026-01-02' }])
    expect(xml).toContain(`<loc>${absoluteUrl('/')}</loc>`)
    expect(xml).toContain(`<loc>${absoluteUrl('/fr')}</loc>`)
  })
})
