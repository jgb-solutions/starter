import type { SignInReason } from '@__APP_SLUG__/core/sign-in-reason'
import { signInReasonText } from '@__APP_SLUG__/core/sign-in-text'
import { useAccountsT } from '@/lib/accounts-i18n'
import { pendingName } from '@/lib/pending-action'

/** Why the visitor is here, at the top of sign-in and sign-up: a calm notice, not an error. */
export function SignInNotice({ reason }: { reason: SignInReason | undefined }) {
  const t = useAccountsT()
  if (!reason) return null
  return (
    <p
      role="status"
      data-testid="sign-in-notice"
      className="mb-6 w-full rounded-xl border border-brand/40 bg-brand/10 px-4 py-3 text-sm font-semibold"
    >
      {signInReasonText(t, reason, pendingName())}
    </p>
  )
}
