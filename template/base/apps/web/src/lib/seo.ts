import { alternates, type Locale, LOCALES, localizedPath } from '@__APP_SLUG__/core/locales'
import { OG_LOCALE } from '@__APP_SLUG__/core/i18n'
import { absoluteUrl, SITE } from '@__APP_SLUG__/core/site'

/**
 * Search and share tags for a page. Every indexable page's route uses it in `head`:
 *
 *   head: ({ match }) => {
 *     const { t, locale } = i18nOf(match.context.i18n)
 *     return seo({ title: t('pricing.title'), description: t('pricing.description'), path: '/pricing', locale })
 *   }
 *
 * It sets the title, description, canonical URL, Open Graph and X (Twitter) tags, and any JSON-LD
 * structured data, so search results and link previews show the right page. Each language's address
 * is its own canonical, and hreflang links name the page in every language (x-default: English).
 * e2e/seo.spec.ts checks every page in e2e/pages.ts, in every language.
 */
type SeoInput = {
  /**
   * The page's own title; the site name is appended ("Pricing · Acme"). A title that already contains
   * the site name is used as is (the home page: "Acme · What it does").
   */
  title: string
  /** 70–160 characters: what the page offers, in the words people search with. */
  description: string
  /** The page's path without a language prefix, e.g. '/pricing'. */
  path: string
  /** The page's language: the canonical URL is `path` in it (/fr/pricing). */
  locale: Locale
  /**
   * Share image path under public/ (defaults to SITE.shareImage): a 1200×630 JPEG or PNG under ~300 KB,
   * so WhatsApp shows it large. `{locale}` in the path becomes the page's language, so each language
   * shares its own card (`'/og/{locale}/pricing.jpg'`, made by `bun run share-images`).
   */
  image?: string
  imageAlt?: string
  /** Pixel size of `image`, when it isn't the standard 1200×630. */
  imageSize?: { width: number; height: number }
  type?: 'website' | 'article' | 'product' | 'profile'
  /** For pages that shouldn't be in search results (404, thank-you pages…). */
  noindex?: boolean
  /** Schema.org objects (see jsonLd helpers below). */
  jsonLd?: object[]
}

export function seo(input: SeoInput) {
  const title = input.title.includes(SITE.name) ? input.title : `${input.title} · ${SITE.name}`
  const url = absoluteUrl(localizedPath(input.path, input.locale))
  const image = shareImagePath(input.image ?? SITE.shareImage, input.locale)
  const imageUrl = image ? absoluteUrl(image) : undefined

  const meta = [
    { title },
    { name: 'description', content: input.description },
    { property: 'og:type', content: input.type ?? 'website' },
    { property: 'og:site_name', content: SITE.name },
    { property: 'og:locale', content: OG_LOCALE[input.locale] },
    ...LOCALES.filter((locale) => locale !== input.locale).map((locale) => ({
      property: 'og:locale:alternate',
      content: OG_LOCALE[locale],
    })),
    { property: 'og:title', content: title },
    { property: 'og:description', content: input.description },
    { property: 'og:url', content: url },
    { name: 'twitter:card', content: imageUrl ? 'summary_large_image' : 'summary' },
    ...(SITE.xHandle ? [{ name: 'twitter:site', content: SITE.xHandle }] : []),
    { name: 'twitter:title', content: title },
    { name: 'twitter:description', content: input.description },
    ...(imageUrl
      ? [
          { property: 'og:image', content: imageUrl },
          { property: 'og:image:secure_url', content: imageUrl },
          { property: 'og:image:type', content: image.endsWith('.png') ? 'image/png' : 'image/jpeg' },
          { property: 'og:image:width', content: String(input.imageSize?.width ?? 1200) },
          { property: 'og:image:height', content: String(input.imageSize?.height ?? 630) },
          { property: 'og:image:alt', content: input.imageAlt ?? title },
          { name: 'twitter:image', content: imageUrl },
        ]
      : []),
    ...(input.noindex ? [{ name: 'robots', content: 'noindex, follow' }] : []),
  ]

  return {
    meta,
    links: input.noindex
      ? []
      : [
          { rel: 'canonical', href: url },
          ...alternates(input.path, SITE.url).map(({ hreflang, href }) => ({ rel: 'alternate', hrefLang: hreflang, href })),
        ],
    scripts: (input.jsonLd ?? []).map((data) => ({
      type: 'application/ld+json',
      // "<" escaped so a value can never close the script tag.
      children: JSON.stringify({ '@context': 'https://schema.org', ...data }).replace(/</g, '\\u003c'),
    })),
  }
}

/** A share image's path in a language: `{locale}` becomes it ('/og/{locale}/home.jpg' → '/og/fr/home.jpg'). */
export function shareImagePath(path: string, locale: Locale): string {
  return path.replaceAll('{locale}', locale)
}

/**
 * Schema.org BreadcrumbList: shows the page's place in the site in Google results.
 * @public (for inner pages; not every project uses it yet)
 */
export function breadcrumbs(items: { name: string; path: string }[]) {
  return {
    '@type': 'BreadcrumbList',
    itemListElement: items.map((item, i) => ({ '@type': 'ListItem', position: i + 1, name: item.name, item: absoluteUrl(item.path) })),
  }
}

/** Schema.org WebSite: the site's name in Google results (home page only). */
export function website(locale: Locale) {
  return { '@type': 'WebSite', name: SITE.name, url: absoluteUrl(localizedPath('/', locale)), inLanguage: locale }
}
