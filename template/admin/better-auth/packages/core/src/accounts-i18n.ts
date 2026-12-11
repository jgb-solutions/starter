import type { Catalog } from '@jgb-solutions/kit/i18n'
import type { Locale } from './locales'
import type { accountsEn } from './messages/accounts/en'

/**
 * The accounts pages' text in the app's languages (sign-in, sign-up, account, admin), apart
 * from the site's own catalog (./i18n.ts) so that only these pages download it. English
 * (messages/accounts/en.ts) is the source: fr and es must have exactly its keys (a type error
 * otherwise; accounts-i18n.test.ts checks placeholders and empty strings).
 */
export type AccountsMessages = typeof accountsEn
export type AccountsTranslation = Catalog<AccountsMessages>

/** One language's accounts catalog, each in its own chunk. */
export function loadAccountsMessages(locale: Locale): Promise<AccountsTranslation> {
  switch (locale) {
    case 'fr':
      return import('./messages/accounts/fr').then((m) => m.accountsFr)
    case 'es':
      return import('./messages/accounts/es').then((m) => m.accountsEs)
    default:
      return import('./messages/accounts/en').then((m) => m.accountsEn)
  }
}
