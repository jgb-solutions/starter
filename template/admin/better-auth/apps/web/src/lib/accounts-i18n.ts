import { createTranslator, type Translator } from '@jgb-solutions/kit/i18n'
import { type Locale } from '@__APP_SLUG__/core/locales'
import { getRouteApi } from '@tanstack/react-router'
import { type AccountsMessages, type AccountsTranslation, loadAccountsMessages } from '@__APP_SLUG__/core/accounts-i18n'

/**
 * The accounts pages' text (sign-in, sign-up, account, admin) in the page's language. Their layout
 * route (routes/{-$locale}/_accounts.tsx) loads the language's accounts catalog into its context as
 * plain data (a route's context travels from the server to the browser, so no functions), and each
 * page makes its `t` from it, like the site's own (lib/i18n.ts).
 */
export type AccountsContext = { locale: Locale; messages: AccountsTranslation }

const loaded = new Map<Locale, Promise<AccountsContext>>()

/** Each language's accounts catalog, loaded once and then reused. */
export function accountsFor(locale: Locale): Promise<AccountsContext> {
  let accounts = loaded.get(locale)
  if (!accounts) {
    accounts = loadAccountsMessages(locale).then((messages) => ({ locale, messages }))
    loaded.set(locale, accounts)
  }
  return accounts
}

const translators = new WeakMap<AccountsTranslation, Translator<AccountsMessages>>()

/** The accounts `t` for a context, made once per catalog: in a route's `head`, `const t = accountsOf(match.context.accounts)`. */
export function accountsOf({ locale, messages }: AccountsContext): Translator<AccountsMessages> {
  let t = translators.get(messages)
  if (!t) {
    t = createTranslator<AccountsMessages>(locale, messages)
    translators.set(messages, t)
  }
  return t
}

const layout = getRouteApi('/{-$locale}/_accounts')

/** `const t = useAccountsT()` in any component under the accounts layout: `t('signIn.title')`. */
export function useAccountsT(): Translator<AccountsMessages> {
  return accountsOf(layout.useRouteContext({ select: (context) => context.accounts }))
}
