import { createFileRoute, Link, useRouter } from '@tanstack/react-router'
import { useState } from 'react'
import { isRole, ROLES } from '@__APP_SLUG__/core/roles'
import { AdminError } from '@/components/admin/AdminError'
import { EndedNotice } from '@/components/admin/EndedNotice'
import { accountsOf, useAccountsT } from '@/lib/accounts-i18n'
import { type AdminRefusal, refusalOf } from '@/lib/admin-refusal'
import { seo } from '@/lib/seo'
import { banUser, setUserPassword, setUserRole, unbanUser } from '@/server/admin'

type Search = { q?: string; page?: number }

export const Route = createFileRoute('/{-$locale}/_accounts/admin/users')({
  validateSearch: (search: Record<string, unknown>): Search => {
    const page = Number(search.page)
    return {
      q: typeof search.q === 'string' && search.q.trim() ? search.q.trim().slice(0, 254) : undefined,
      page: Number.isInteger(page) && page > 1 ? page : undefined,
    }
  },
  loaderDeps: ({ search }) => search,
  loader: async ({ deps }) => (await import('@/server/admin')).listUsers({ data: { search: deps.q, page: deps.page ?? 1 } }),
  errorComponent: AdminError,
  head: ({ match }) => {
    const t = accountsOf(match.context.accounts)
    return seo({
      title: t('admin.users'),
      description: t('admin.users'),
      path: '/admin/users',
      noindex: true,
      locale: match.context.i18n.locale,
    })
  },
  component: Users,
})

function Users() {
  const t = useAccountsT()
  const { users, total, pageSize } = Route.useLoaderData()
  const { q, page = 1 } = Route.useSearch()
  const { user: me } = Route.useRouteContext()
  const router = useRouter()
  const navigate = Route.useNavigate()
  const [message, setMessage] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [ended, setEnded] = useState<AdminRefusal | null>(null)
  const pages = Math.max(1, Math.ceil(total / pageSize))

  async function act(action: () => Promise<{ ok: true } | { ok: false; message: string }>) {
    setMessage(null)
    setNotice(null)
    setEnded(null)
    try {
      const result = await action()
      if (!result.ok) setMessage(result.message)
    } catch (error) {
      // A session ended: say so and leave the page as it is (nothing typed is lost, nothing reloads).
      const refusal = refusalOf(error)
      if (!refusal) throw error
      setEnded(refusal)
      return
    }
    await router.invalidate()
  }

  return (
    <>
      <h1 className="mb-6 text-3xl font-black">{t('admin.users')}</h1>
      <form
        role="search"
        className="mb-6 flex gap-2"
        onSubmit={(e) => {
          e.preventDefault()
          const value = String(new FormData(e.currentTarget).get('q') ?? '').trim()
          void navigate({ search: { q: value || undefined, page: undefined } })
        }}
      >
        <label htmlFor="user-search" className="sr-only">
          {t('admin.search')}
        </label>
        <input id="user-search" name="q" type="search" defaultValue={q} placeholder={t('admin.search')} className="input" />
        <button type="submit" className="btn shrink-0">
          {t('admin.searchButton')}
        </button>
      </form>

      {ended && <EndedNotice refusal={ended} />}

      {message && (
        <p role="alert" className="mb-4 rounded-xl border border-red-500/50 bg-red-500/10 px-3 py-2 text-sm">
          {message}
        </p>
      )}

      {notice && (
        <p
          role="status"
          className="mb-4 break-all rounded-xl border border-text/20 bg-surface px-3 py-2 text-sm"
          data-testid="password-notice"
        >
          {notice}
        </p>
      )}

      {users.length === 0 ? (
        <p className="text-muted">{t('admin.empty')}</p>
      ) : (
        <ul className="divide-y divide-text/10 rounded-2xl bg-surface">
          {users.map((user) => (
            <li
              key={user.id}
              data-testid="user-row"
              className="grid grid-cols-1 gap-3 p-4 sm:grid-cols-[minmax(0,1fr)_9rem_8rem_auto] sm:items-center"
            >
              <div className="min-w-0">
                <p className="break-all font-semibold">{user.username}</p>
                {user.email && <p className="break-all text-sm text-muted">{user.email}</p>}
                <p className="text-xs text-muted">
                  {t('admin.joined')} {user.createdAt.slice(0, 10)}
                </p>
              </div>
              <div>
                <label
                  className="mb-1 block text-xs font-semibold uppercase tracking-widest text-muted sm:sr-only"
                  htmlFor={`role-${user.id}`}
                >
                  {t('admin.role')}
                </label>
                <select
                  id={`role-${user.id}`}
                  className="w-full rounded-lg border border-text/20 bg-page px-2 py-1.5 text-sm text-text"
                  value={isRole(user.role) ? user.role : 'user'}
                  disabled={user.id === me.id}
                  onChange={(e) => {
                    const role = e.target.value
                    if (isRole(role)) void act(() => setUserRole({ data: { userId: user.id, role } }))
                  }}
                >
                  {ROLES.map((role) => (
                    <option key={role} value={role}>
                      {t(`roles.${role}`)}
                    </option>
                  ))}
                </select>
              </div>
              <p className="text-sm">
                <span className="sr-only">{t('admin.status')}: </span>
                {/* Keyed so a translated page shows the new status, not the old translation (LESSONS.md). */}
                <span key={String(user.banned)}>{user.banned ? t('admin.banned') : t('admin.active')}</span>
              </p>
              <div className="flex flex-wrap gap-2 sm:justify-end">
                {user.id !== me.id && (
                  <button
                    type="button"
                    className="rounded-lg border border-text/20 px-3 py-1.5 text-sm font-semibold hover:bg-page"
                    onClick={() =>
                      act(async () => {
                        const result = await setUserPassword({ data: { userId: user.id } })
                        if (result.ok) setNotice(t('admin.passwordSet', { who: user.username, password: result.password }))
                        return result.ok ? { ok: true as const } : result
                      })
                    }
                  >
                    {t('admin.setPassword')}
                  </button>
                )}
                {user.id !== me.id && (
                  <button
                    type="button"
                    className="rounded-lg border border-text/20 px-3 py-1.5 text-sm font-semibold hover:bg-page"
                    onClick={() =>
                      act(() => (user.banned ? unbanUser({ data: { userId: user.id } }) : banUser({ data: { userId: user.id } })))
                    }
                  >
                    <span key={String(user.banned)}>{user.banned ? t('admin.unban') : t('admin.ban')}</span>
                  </button>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}

      {pages > 1 && (
        <nav aria-label={t('admin.pageOf', { page, pages })} className="mt-6 flex items-center justify-between text-sm">
          {page > 1 ? (
            <Link from={Route.fullPath} search={{ q, page: page - 1 > 1 ? page - 1 : undefined }} className="btn">
              {t('admin.previous')}
            </Link>
          ) : (
            <span />
          )}
          <span className="text-muted">{t('admin.pageOf', { page, pages })}</span>
          {page < pages ? (
            <Link from={Route.fullPath} search={{ q, page: page + 1 }} className="btn">
              {t('admin.next')}
            </Link>
          ) : (
            <span />
          )}
        </nav>
      )}
    </>
  )
}
