import type { Translator } from '@jgb-solutions/kit/i18n'
import type { AccountsMessages } from './accounts-i18n'
import type { SignInReason } from './sign-in-reason'

/**
 * The words for sign-in reasons (./sign-in-reason.ts), apart from the URL check: only the sign-in
 * pages and the confirmation load them, never every visitor's route config. The text itself is in
 * the accounts catalogs (messages/accounts/<language>.ts, `reasons` and `done`).
 */

/**
 * The notice at the top of sign-in and sign-up. `name` is the item the visitor tapped, known only when
 * they came from its button in this tab (never read from the URL). Add a case per reason, with its
 * words in every accounts catalog, for example `case 'favorite': return name ? t('reasons.favoriteNamed', { name }) : t('reasons.favorite')`.
 */
export function signInReasonText(t: Translator<AccountsMessages>, reason: SignInReason, name?: string): string {
  switch (reason) {
    case 'account':
      return t('reasons.account')
    case 'admin':
      return name ? t('reasons.adminNamed', { name }) : t('reasons.admin')
  }
}

/**
 * What the page says once sign-in has done what the visitor tried (the `#done=` fragment): one per
 * pending action (`favorite`), each with its words under `done` in every accounts catalog.
 * `signed-in` is for visitors who came from a page that needs an account, with nothing else pending.
 */
export const DONE_ACTIONS = ['signed-in'] as const
export type DoneAction = (typeof DONE_ACTIONS)[number]

export function doneAction(value: unknown): DoneAction | undefined {
  return DONE_ACTIONS.find((action) => action === value)
}
