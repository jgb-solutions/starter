import { createFileRoute, Link, notFound, Outlet, redirect } from '@tanstack/react-router'
import { AdminError } from '@/components/admin/AdminError'
import { PageLoading } from '@/components/PageLoading'
import { useAccountsT } from '@/lib/accounts-i18n'
import { localeParams, useI18n } from '@/lib/i18n'

/**
 * The admin panel's frame, in the browser only (`ssr: false`, which its pages inherit): the server
 * renders only the spinner. `beforeLoad` chooses what to show (sign-in, a 404 so the panel doesn't
 * advertise itself, or the panel); who may see or change anything is decided by the server, at every
 * call (server/admin.ts: Cloudflare Access's token and the account's role). Server functions are
 * imported as loaders run, never at the top of a route file: that would be part of every visitor's
 * first download (check:bundle). Add the project's own sections to ADMIN_NAV (a key of the accounts
 * catalog) and as files under routes/{-$locale}/_accounts/admin/.
 */
export const ADMIN_NAV = [
  { to: '/{-$locale}/admin', label: 'admin.overview', exact: true },
  { to: '/{-$locale}/admin/users', label: 'admin.users', exact: false },
] as const

export const Route = createFileRoute('/{-$locale}/_accounts/admin')({
  ssr: false,
  beforeLoad: async ({ location, context }) => {
    const { enterAdmin } = await import('@/server/admin')
    const admin = await enterAdmin()
    if (admin.ok) return { user: admin.user }
    if (admin.refusal === 'admin-refused:session') {
      throw redirect({
        to: '/{-$locale}/sign-in',
        params: localeParams(context.i18n.locale),
        search: { redirect: location.href, reason: 'admin' },
      })
    }
    if (admin.refusal === 'admin-refused:role') throw notFound()
    throw new Error(admin.refusal)
  },
  head: () => ({ meta: [{ name: 'robots', content: 'noindex, nofollow' }] }),
  component: AdminLayout,
  pendingComponent: PageLoading,
  pendingMinMs: 0,
  errorComponent: AdminError,
})

/** The admin sidebar around its pages. The root route already renders the page frame (`<Layout>`). */
function AdminLayout() {
  const t = useAccountsT()
  const { locale } = useI18n()
  return (
    <div className="grid grid-cols-1 gap-6 md:grid-cols-[12rem_minmax(0,1fr)]">
      <nav aria-label={t('admin.title')}>
        <p className="mb-2 text-xs font-semibold uppercase tracking-widest text-muted">{t('admin.title')}</p>
        <ul className="flex flex-wrap gap-1 md:flex-col">
          {ADMIN_NAV.map((item) => (
            <li key={item.to}>
              <Link
                to={item.to}
                params={localeParams(locale)}
                activeOptions={{ exact: item.exact }}
                className="block rounded-lg px-3 py-2 text-sm font-semibold hover:bg-surface"
                activeProps={{ className: 'bg-surface', 'aria-current': 'page' }}
              >
                {t(item.label)}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
      <div className="min-w-0">
        <Outlet />
      </div>
    </div>
  )
}
