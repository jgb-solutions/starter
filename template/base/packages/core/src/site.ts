/** Site-wide settings shared by the web app and the mobile app. */
export const SITE = {
  name: '__APP_NAME__',
  description: '__APP_DESCRIPTION__',
  /** Production URL, without a trailing slash. Canonical URLs, the sitemap and share links use it. */
  url: 'https://example.com',
  /** Who runs the site, and the address that answers people: the privacy page names both. */
  owner: 'JGB Solutions',
  contact: 'services@jgb.solutions',
  /** Language of the content (the `lang` attribute and og:locale). */
  locale: 'en_US',
  /**
   * Default share image (path under apps/web/public), shown when a page is shared on WhatsApp,
   * Facebook, X…: 1200×630 PNG or JPEG. Leave empty until there is one. `{locale}` in the path
   * becomes the page's language: '/og/{locale}/home.jpg' after `bun run share-images`.
   */
  shareImage: '' as string,
  /** The site's X (Twitter) account, e.g. '@acme': link previews on X credit it (twitter:site). Empty if none. */
  xHandle: '' as string,
} as const

/**
 * The full URL of a path on the site, encoded the way browsers and sitemaps write it: a space becomes
 * %20, accents are percent-encoded, and an already encoded path stays as it is. Canonical URLs,
 * og:url and the sitemap must match exactly.
 */
export function absoluteUrl(path: string): string {
  return new URL(path.startsWith('/') ? path : `/${path}`, SITE.url).href
}
