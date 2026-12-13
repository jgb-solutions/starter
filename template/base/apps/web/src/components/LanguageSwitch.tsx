import { localizedPath, switchTarget } from '@__APP_SLUG__/core/locales'
import { useMatches, useRouter, useRouterState } from '@tanstack/react-router'
import { useEffect } from 'react'
import { rememberedLocale, rememberLocale, useI18n } from '@/lib/i18n'

/**
 * The language rule (docs/I18N.md): a prefixed address (/fr, /es) is always honoured; on an unprefixed
 * English one, the browser moves the visitor once, after the page shows, to their saved or preferred
 * language, and remembers it. Never a server redirect, so each address stays one cacheable page and
 * crawlers are never moved. Shows nothing.
 */
export function LanguageSwitch() {
  const { locale } = useI18n()
  const router = useRouter()
  const href = useRouterState({ select: (state) => state.location.href })
  // Only pages that exist in every language (routes/{-$locale}) can move to another one.
  const translated = useMatches({ select: (matches) => matches.some((match) => match.routeId.startsWith('/{-$locale}')) })

  useEffect(() => {
    if (!translated) return
    const target = switchTarget({
      current: locale,
      chosen: rememberedLocale(),
      acceptLanguage: navigator.languages.join(','),
      fromOwnSite: document.referrer.startsWith(`${location.origin}/`),
    })
    if (!target) return
    rememberLocale(target)
    void router.navigate({ href: localizedPath(href, target), replace: true })
  }, [translated, locale, href, router])

  return null
}
