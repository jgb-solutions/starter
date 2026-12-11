import { DEFAULT_LOCALE, isLocale } from '@__APP_SLUG__/core/locales'
import { createFileRoute, notFound, redirect } from '@tanstack/react-router'

/**
 * Every page in every language (packages/core/src/locales.ts): English at its plain address
 * (/privacy), the others under their code (/fr/privacy, /es/privacy). Add new pages inside this folder; API routes and
 * the sitemap stay outside it. The language itself is read in the root route (src/lib/i18n.ts).
 */
export const Route = createFileRoute('/{-$locale}')({
  beforeLoad: ({ params, location }) => {
    if (params.locale === undefined) return
    // English has no prefix: /en/privacy is /privacy.
    if (params.locale === DEFAULT_LOCALE) throw redirect({ href: withoutEnglishPrefix(location.href), statusCode: 301 })
    // /xx/… with an unknown code is a missing page, not English.
    if (!isLocale(params.locale)) throw notFound()
  },
})

/** "/en/privacy?x=1" → "/privacy?x=1", "/en" → "/". (kit's stripLocale leaves /en alone: English has no prefix.) */
function withoutEnglishPrefix(href: string): string {
  const rest = href.slice(`/${DEFAULT_LOCALE}`.length)
  return rest.startsWith('/') ? rest : `/${rest}`
}
