import type { Translator } from '@jgb-solutions/kit/i18n'
import type { AccountsMessages } from '@__APP_SLUG__/core/accounts-i18n'
import { accountsTranslatorFor } from './accounts-text-core'
import { useI18n } from './i18n'

/** `const t = useAccountsT()`, then `t('signIn.title')`. */
export function useAccountsT(): Translator<AccountsMessages> {
  return accountsTranslatorFor(useI18n().locale)
}
