import type { SignInReason } from '@__APP_SLUG__/core/sign-in-reason'
import type { DoneAction } from '@__APP_SLUG__/core/sign-in-text'

/**
 * What a signed-out visitor tapped (a heart, Follow), kept in this tab's memory only: no storage,
 * nothing in the URL but the allow-listed reason. The button sets it and opens sign-in; sign-in and
 * sign-up finish it once the person is in (finishPending), then the page they came from says it's done
 * (DoneToastGate in the root route). A full reload on the way (a social sign-in round trip) drops it:
 * the visitor is signed in all the same and can tap again.
 *
 *   const { locale } = useI18n()
 *   setPending({ kind: 'favorite', name: item.name, run: () => addFavorite({ data: { id: item.id } }) })
 *   void navigate({ to: '/{-$locale}/sign-in', params: localeParams(locale), search: { redirect: location.pathname + location.search, reason: 'favorite' } })
 */
export type PendingAction = { kind: DoneAction; name?: string; run: () => Promise<unknown> }

let pending: PendingAction | undefined

/** @public Called by the project's buttons that need an account. */
export function setPending(action: PendingAction): void {
  pending = action
}

/** The name of what the visitor tapped, for the sign-in notice. */
export function pendingName(): string | undefined {
  return pending?.name
}

/**
 * Does what the visitor tried, once signed in, and returns what was done for the confirmation. With
 * nothing pending, a visitor who came from a page that needs an account (`reason`) is told they're in.
 */
export async function finishPending(reason: SignInReason | undefined): Promise<DoneAction | undefined> {
  const action = pending
  pending = undefined
  if (!action) return reason ? 'signed-in' : undefined
  try {
    await action.run()
    return action.kind
  } catch {
    // Signed in all the same: they can tap it again.
    return undefined
  }
}

/** Where to go after signing in: back to the page, with `#done=` when something was done. */
export function afterSignIn(next: string, done: DoneAction | undefined): string {
  return done ? `${next.split('#')[0]}#done=${done}` : next
}
