import { type Locale, localizedPath, suggestLocale } from '@__APP_SLUG__/core/locales'
import { useMatches, useRouterState } from '@tanstack/react-router'
import { useState, useSyncExternalStore } from 'react'
import { LANGUAGE_OFFER } from '@__APP_SLUG__/core/i18n'
import { rememberedLocale, rememberLocale, useI18n } from '@/lib/i18n'

/**
 * Offers the page in the browser's language when it differs from the page's, written in that
 * language. Never a redirect (Google advises against them, and a shared link must open as sent).
 * It reads the browser's languages after the page shows, so every address stays one cacheable
 * page; the offer goes away for good once the visitor picks or declines (a cookie).
 */
export function LanguageOffer() {
  const { locale } = useI18n()
  const href = useRouterState({ select: (state) => state.location.href })
  // The browser's languages and the cookie exist only in the browser: none on the server and while
  // the page hydrates (so both render the same), then the suggestion.
  const suggested = useSyncExternalStore(
    noSubscription,
    () => suggestLocale({ acceptLanguage: navigator.languages.join(','), current: locale, chosen: rememberedLocale() }),
    () => null,
  )
  const [dismissed, setDismissed] = useState(false)
  // Only pages that exist in every language (routes/{-$locale}) can offer another one.
  const translated = useMatches({ select: (matches) => matches.some((match) => match.routeId.startsWith('/{-$locale}')) })
  const offer: Locale | null = dismissed || !translated ? null : suggested

  if (!offer) return null
  const text = LANGUAGE_OFFER[offer]
  return (
    <aside lang={offer} className="border-b border-white/10 bg-surface" aria-label={text.text}>
      <div className="mx-auto flex max-w-5xl flex-wrap items-center gap-x-4 gap-y-2 px-4 py-2 text-sm">
        <p className="flex-1">{text.text}</p>
        <a href={localizedPath(href, offer)} hrefLang={offer} onClick={() => rememberLocale(offer)} className="btn">
          {text.switch}
        </a>
        <button
          type="button"
          className="btn btn-secondary"
          onClick={() => {
            rememberLocale(locale)
            setDismissed(true)
          }}
        >
          {text.dismiss}
        </button>
      </div>
    </aside>
  )
}

/** Nothing to listen to: the languages are read once per render. */
function noSubscription() {
  return () => {}
}
