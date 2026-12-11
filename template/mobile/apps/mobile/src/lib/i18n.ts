import type { Translator } from '@jgb-solutions/kit/i18n'
import type { Locale } from '@__APP_SLUG__/core/locales'
import type { Messages } from '@__APP_SLUG__/core/i18n'
import { useLocales } from 'expo-localization'
import { localeOf, translatorFor } from './i18n-core'

/**
 * The app follows the phone's language (Settings, or the app's own language on iOS and Android 13+:
 * app.json's expo-localization plugin lists the four), never a choice stored in the app. `useLocales`
 * re-renders when it changes.
 */
export function useI18n(): { locale: Locale; t: Translator<Messages> } {
  const locale = localeOf(useLocales().map((entry) => entry.languageTag))
  return { locale, t: translatorFor(locale) }
}

/** `const t = useT()`, then `t('home.add')`: the website's keys, typed. */
export function useT(): Translator<Messages> {
  return useI18n().t
}
