import { LOCALE_NAMES, LOCALES, localizedPath } from '@__APP_SLUG__/core/locales'
import { useMatches, useRouterState } from '@tanstack/react-router'
import { rememberLocale, useI18n } from '@/lib/i18n'

/**
 * The same page in each language, as plain links: they work without JavaScript, and crawlers follow
 * them to every language. A click remembers the choice (a cookie), which the language switch
 * (LanguageSwitch) follows from then on. Pages outside routes/{-$locale} have no other language, so it
 * shows nothing there. (The accounts add-on's sign-in, account and admin pages are inside it, under
 * routes/{-$locale}/_accounts, and translated.)
 */
export function LanguageSwitcher({ className = '' }: { className?: string }) {
  const { locale, t } = useI18n()
  const href = useRouterState({ select: (state) => state.location.href })
  const translated = useMatches({ select: (matches) => matches.some((match) => match.routeId.startsWith('/{-$locale}')) })
  if (!translated) return null
  return (
    <nav aria-label={t('layout.language')} className={className}>
      <ul className="flex flex-wrap gap-x-3">
        {LOCALES.map((code) => (
          <li key={code}>
            <a
              href={localizedPath(href, code)}
              hrefLang={code}
              lang={code}
              aria-current={code === locale ? 'true' : undefined}
              onClick={() => rememberLocale(code)}
              className={`inline-block py-2 underline-offset-4 ${code === locale ? 'font-semibold text-text' : 'hover:underline'}`}
            >
              {LOCALE_NAMES[code]}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  )
}
