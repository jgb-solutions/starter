import { createFileRoute } from '@tanstack/react-router'
import { AdminError } from '@/components/admin/AdminError'
import { accountsOf, useAccountsT } from '@/lib/accounts-i18n'
import { seo } from '@/lib/seo'

export const Route = createFileRoute('/{-$locale}/_accounts/admin/')({
  loader: async () => (await import('@/server/admin')).getAdminOverview(),
  errorComponent: AdminError,
  head: ({ match }) => {
    const t = accountsOf(match.context.accounts)
    return seo({
      title: t('admin.title'),
      description: t('admin.overview'),
      path: '/admin',
      noindex: true,
      locale: match.context.i18n.locale,
    })
  },
  component: Overview,
})

function Overview() {
  const t = useAccountsT()
  const stats = Route.useLoaderData()
  const tiles = [
    { label: t('admin.totalUsers'), value: stats.users, id: 'stat-users' },
    { label: t('admin.admins'), value: stats.admins, id: 'stat-admins' },
    { label: t('admin.withPasskey'), value: stats.withPasskey, id: 'stat-passkeys' },
  ]
  return (
    <>
      <h1 className="mb-6 text-3xl font-black">{t('admin.overview')}</h1>
      <ul className="grid gap-4 sm:grid-cols-3">
        {tiles.map((tile) => (
          <li key={tile.id} className="rounded-2xl bg-surface p-5">
            <p className="text-sm text-muted">{tile.label}</p>
            <p className="mt-1 text-3xl font-black tabular-nums" data-testid={tile.id}>
              {tile.value}
            </p>
          </li>
        ))}
      </ul>
    </>
  )
}
