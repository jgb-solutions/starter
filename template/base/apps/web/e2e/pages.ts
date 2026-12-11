import { LOCALES, localizedPath } from '@__APP_SLUG__/core/locales'

/**
 * Every page people can land on. The accessibility, phone-layout and SEO tests run on each one:
 * add every new page (one example per page type, e.g. one product page) here. Paths are the English
 * ones (no language prefix): the tests run each page in every language (`localizedPages` below).
 */
export const PAGES = ['/', '/privacy']

/** Each page in each language: '/privacy', '/fr/privacy', '/es/privacy'. */
export const LOCALIZED_PAGES = PAGES.flatMap((path) => LOCALES.map((locale) => ({ path, locale, url: localizedPath(path, locale) })))
