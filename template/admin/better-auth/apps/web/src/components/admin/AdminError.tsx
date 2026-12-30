import { type ErrorComponentProps, useLocation } from '@tanstack/react-router'
import { useEffect } from 'react'
import { ErrorMessage, NotFoundMessage } from '@/components/PageMessage'
import { useAccountsT } from '@/lib/accounts-i18n'
import { ADMIN_REFUSED, refusalOf, reloadOnce } from '@/lib/admin-refusal'

/** A page of the panel that couldn't load. A session that ended reloads once by itself, then says so. */
export function AdminError(props: ErrorComponentProps) {
  const refusal = refusalOf(props.error)
  if (!refusal) return <ErrorMessage {...props} />
  return refusal === ADMIN_REFUSED.role ? <NotFoundMessage /> : <Ended />
}

function Ended() {
  const t = useAccountsT()
  const address = useLocation({ select: (location) => location.href })
  useEffect(() => void reloadOnce(), [])
  return (
    <section className="mx-auto max-w-md py-16 text-center" role="alert">
      <h1 className="mb-4 text-3xl font-black text-balance">{t('admin.sessionEnded')}</h1>
      <p className="mb-8 text-pretty text-muted">{t('admin.endedBody')}</p>
      {/* A plain link: a full page load. */}
      <a href={address} className="btn">
        {t('admin.signInAgain')}
      </a>
    </section>
  )
}
