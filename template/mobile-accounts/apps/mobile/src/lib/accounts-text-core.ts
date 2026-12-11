import { createTranslator, type Translator } from '@jgb-solutions/kit/i18n'
import { type Locale } from '@__APP_SLUG__/core/locales'
import type { AccountsMessages, AccountsTranslation } from '@__APP_SLUG__/core/accounts-i18n'
import { accountsEn } from '@__APP_SLUG__/core/messages/accounts/en'
import { accountsEs } from '@__APP_SLUG__/core/messages/accounts/es'
import { accountsFr } from '@__APP_SLUG__/core/messages/accounts/fr'

/**
 * The accounts screens' words, in the phone's language: the website's accounts catalogs
 * (packages/core/src/messages/accounts), all shipped with the app like the site's own
 * (./i18n-core.ts). English fills any gap. Pure (no React Native), so tests can use it; the hook is
 * in ./accounts-text.ts.
 */
const CATALOGS: Record<Locale, AccountsTranslation> = { en: accountsEn, fr: accountsFr, es: accountsEs }

const translators = new Map<Locale, Translator<AccountsMessages>>()

/** The accounts `t` for a language, made once. */
export function accountsTranslatorFor(locale: Locale): Translator<AccountsMessages> {
  let t = translators.get(locale)
  if (!t) {
    t = createTranslator<AccountsMessages>(locale, CATALOGS[locale], accountsEn)
    translators.set(locale, t)
  }
  return t
}
