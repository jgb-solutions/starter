import { createFileRoute, Link, notFound, Outlet, redirect } from '@tanstack/react-router'
import { canOpenAdmin } from '@__APP_SLUG__/core/roles'
import { useAccountsT } from '@/lib/accounts-i18n'
import { localeParams, useI18n } from '@/lib/i18n'
import { getViewer } from '@/server/account'

/**
 * The admin panel's frame. Only accounts with an admin-panel role get in (others see a 404, so the
 * panel doesn't advertise itself); the server functions check again on every call. Add the
 * project's own sections to ADMIN_NAV (a key of the accounts catalog, translated when shown) and as
 * files under routes/{-$locale}/_accounts/admin/.
 */
export const ADMIN_NAV = [
  { to: '/{-$locale}/admin', label: 'admin.overview', exact: true },
  { to: '/{-$locale}/admin/users', label: 'admin.users', exact: false },
] as const

export const Route = createFileRoute('/{-$locale}/_accounts/admin')({
  beforeLoad: async ({ location, context }) => {
    const { user } = await getViewer()
    if (!user) {
      throw redirect({
        to: '/{-$locale}/sign-in',
        params: localeParams(context.i18n.locale),
        search: { redirect: location.href, reason: 'admin' },
      })
    }
    if (!canOpenAdmin(user.role)) throw notFound()
    return { user }
  },
  head: () => ({ meta: [{ name: 'robots', content: 'noindex, nofollow' }] }),
  component: AdminLayout,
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
