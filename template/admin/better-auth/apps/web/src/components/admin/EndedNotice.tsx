import { useLocation } from '@tanstack/react-router'
import { useAccountsT } from '@/lib/accounts-i18n'
import { ADMIN_REFUSED, type AdminRefusal } from '@/lib/admin-refusal'

/**
 * A change was refused because a session ended. The page stays as it is, with what was typed: signing
 * in again happens in a new tab, then the change can be made here.
 */
export function EndedNotice({ refusal }: { refusal: AdminRefusal }) {
  const t = useAccountsT()
  const address = useLocation({ select: (location) => location.href })
  return (
    <div role="alert" className="mb-4 rounded-xl border border-red-500/50 bg-red-500/10 px-3 py-3 text-sm">
      <p className="font-semibold">{t(refusal === ADMIN_REFUSED.access ? 'admin.accessEnded' : 'admin.sessionEnded')}</p>
      <p className="mt-1">{t('admin.changeNotMade')}</p>
      <a href={address} target="_blank" rel="noopener" className="btn mt-3">
        {t('admin.signInAgain')}
      </a>
    </div>
  )
}
