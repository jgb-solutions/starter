import { defineLocales } from '@jgb-solutions/kit/i18n'

/**
 * The site's and the app's languages: English, French and Spanish (Haitian Creole
 * dropped, since AdSense and AdMob don't support it and "French is enough anyway"). The one place to
 * change them: every path, hreflang link, language offer and the `Locale` type come from here, so
 * import these, never the same names from @jgb-solutions/kit/i18n (whose top-level helpers cover all
 * of kit's languages). A Creole-first project lists 'ht' here, and can make it the default.
 * How to add a language: docs/I18N.md.
 */
export const {
  LOCALES,
  DEFAULT_LOCALE,
  LOCALE_NAMES,
  isLocale,
  localeFromPath,
  stripLocale,
  defaultLocaleRedirect,
  localizedPath,
  alternates,
  negotiate,
  suggestLocale,
} = defineLocales({ locales: ['en', 'fr', 'es'], defaultLocale: 'en' })

export type Locale = (typeof LOCALES)[number]
