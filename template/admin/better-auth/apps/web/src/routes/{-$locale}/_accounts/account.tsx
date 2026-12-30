import { localizedPath } from '@__APP_SLUG__/core/locales'
import { createFileRoute, Link, redirect, useRouter } from '@tanstack/react-router'
import { useState } from 'react'
import { authError, googleErrorText } from '@__APP_SLUG__/core/auth-text'
import { canOpenAdmin } from '@__APP_SLUG__/core/roles'
import { AuthCard, Field, FormMessage, GOOGLE_BUTTON, GoogleMark } from '@/components/AuthCard'
import { accountsOf, useAccountsT } from '@/lib/accounts-i18n'
import { localeParams, useI18n } from '@/lib/i18n'
import { addPasskey } from '@/lib/passkey'
import { seo } from '@/lib/seo'
import { PASSWORD_MAX, PASSWORD_MIN } from '@__APP_SLUG__/core/roles'
import {
  changePassword,
  connectGoogle,
  getViewer,
  googleSignInOn,
  listMyPasskeys,
  myGoogleConnected,
  removePasskey,
  signOut,
} from '@/server/account'

export const Route = createFileRoute('/{-$locale}/_accounts/account')({
  // What "Connect Google" brought back: `connected=google`, or Google's `error` (only known codes are shown).
  validateSearch: (search: Record<string, unknown>): { connected?: 'google'; error?: string } => ({
    connected: search.connected === 'google' ? 'google' : undefined,
    error: typeof search.error === 'string' ? search.error.slice(0, 100) : undefined,
  }),
  beforeLoad: async ({ location, context }) => {
    const { user } = await getViewer()
    if (!user) {
      throw redirect({
        to: '/{-$locale}/sign-in',
        params: localeParams(context.i18n.locale),
        search: { redirect: location.href, reason: 'account' },
      })
    }
    return { user }
  },
  loader: async ({ context }) => {
    const [passkeys, google] = await Promise.all([listMyPasskeys(), googleSignInOn()])
    return { user: context.user, passkeys, google, googleConnected: google ? await myGoogleConnected() : false }
  },
  head: ({ match }) => {
    const t = accountsOf(match.context.accounts)
    return seo({
      title: t('account.title'),
      description: t('account.description'),
      path: '/account',
      noindex: true,
      locale: match.context.i18n.locale,
    })
  },
  component: Account,
})

function Account() {
  const t = useAccountsT()
  const { locale } = useI18n()
  const { user, passkeys, google, googleConnected } = Route.useLoaderData()
  const { connected, error: googleError } = Route.useSearch()
  const router = useRouter()
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<{ kind: 'error' | 'success'; text: string } | null>(null)
  // Only a site with Google can get Google's refusals; elsewhere `?error=` is ignored.
  const googleProblem = google ? googleErrorText(t, googleError) : undefined
  const [googleMessage, setGoogleMessage] = useState<{ kind: 'error' | 'success'; text: string } | null>(
    googleProblem
      ? { kind: 'error', text: googleProblem }
      : connected === 'google' && googleConnected
        ? { kind: 'success', text: t('account.googleJustConnected') }
        : null,
  )

  async function onConnectGoogle() {
    setBusy(true)
    setGoogleMessage(null)
    const result = await connectGoogle({ data: { locale } }).catch(() => ({ ok: false as const, code: 'fallback' }))
    if (result.ok) return window.location.assign(result.url)
    setGoogleMessage({ kind: 'error', text: authError(t, result.code) })
    setBusy(false)
  }

  async function onAddPasskey() {
    setBusy(true)
    setMessage(null)
    const result = await addPasskey(t('account.passkeyName', { date: new Date().toLocaleDateString(locale) }))
    setMessage(result.ok ? { kind: 'success', text: t('account.passkeyAdded') } : { kind: 'error', text: authError(t, result.code) })
    await router.invalidate()
    setBusy(false)
  }

  async function onChangePassword(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const formEl = e.currentTarget
    const form = new FormData(formEl)
    setBusy(true)
    setMessage(null)
    const result = await changePassword({
      data: { currentPassword: String(form.get('currentPassword')), password: String(form.get('password')) },
    }).catch(() => ({ ok: false as const, code: 'fallback' }))
    if (result.ok) formEl.reset()
    setMessage(result.ok ? { kind: 'success', text: t('account.passwordChanged') } : { kind: 'error', text: authError(t, result.code) })
    setBusy(false)
  }

  async function onRemovePasskey(id: string) {
    setBusy(true)
    setMessage(null)
    const result = await removePasskey({ data: { id } })
    if (!result.ok) setMessage({ kind: 'error', text: authError(t, result.code) })
    await router.invalidate()
    setBusy(false)
  }

  async function onSignOut() {
    setBusy(true)
    await signOut()
    window.location.assign(localizedPath('/', locale))
  }

  return (
    <AuthCard title={t('account.title')}>
      <dl className="mb-6 grid gap-3">
        <div>
          <dt className="text-xs font-semibold uppercase tracking-widest text-muted">{t('account.username')}</dt>
          <dd data-testid="account-name">{user.username}</dd>
        </div>
        {user.email && (
          <div>
            <dt className="text-xs font-semibold uppercase tracking-widest text-muted">{t('account.email')}</dt>
            <dd>{user.email}</dd>
          </div>
        )}
      </dl>
      <section className="mb-6" aria-labelledby="passkeys">
        <h2 id="passkeys" className="text-lg font-bold">
          {t('account.passkeys')}
        </h2>
        <p className="mb-3 text-sm text-muted">{t('account.passkeysHelp')}</p>
        {message && <FormMessage kind={message.kind}>{message.text}</FormMessage>}
        {passkeys.length === 0 ? (
          <p className="mb-3 text-sm">{t('account.noPasskeys')}</p>
        ) : (
          <ul className="mb-3 grid gap-2" data-testid="passkeys">
            {passkeys.map((row) => (
              <li key={row.id} className="flex items-center justify-between gap-3">
                <span>{row.name ?? t('account.passkeyName', { date: new Date(row.createdAt).toLocaleDateString(locale) })}</span>
                <button type="button" className="btn btn-secondary" disabled={busy} onClick={() => onRemovePasskey(row.id)}>
                  {t('account.removePasskey')}
                </button>
              </li>
            ))}
          </ul>
        )}
        <button type="button" className="btn w-full" disabled={busy} onClick={onAddPasskey}>
          {t('account.addPasskey')}
        </button>
      </section>
      {google && (
        <section className="mb-6" aria-labelledby="google">
          <h2 id="google" className="text-lg font-bold">
            {t('account.google')}
          </h2>
          {googleMessage && <FormMessage kind={googleMessage.kind}>{googleMessage.text}</FormMessage>}
          {googleConnected ? (
            <p className="text-sm" data-testid="google-connected">
              {t('account.googleConnected')}
            </p>
          ) : (
            <>
              <p className="mb-3 text-sm text-muted">{t('account.googleHelp')}</p>
              <button type="button" className={GOOGLE_BUTTON} disabled={busy} onClick={onConnectGoogle}>
                <GoogleMark />
                {t('account.connectGoogle')}
              </button>
            </>
          )}
        </section>
      )}
      <section className="mb-6" aria-labelledby="password">
        <h2 id="password" className="mb-3 text-lg font-bold">
          {t('account.changePassword')}
        </h2>
        <form method="post" onSubmit={onChangePassword} noValidate>
          <Field label={t('account.currentPassword')} name="currentPassword" type="password" autoComplete="current-password" required />
          <Field
            label={t('fields.newPassword')}
            name="password"
            type="password"
            autoComplete="new-password"
            required
            minLength={PASSWORD_MIN}
            maxLength={PASSWORD_MAX}
          />
          <button type="submit" className="btn btn-secondary w-full" disabled={busy}>
            {t('account.savePassword')}
          </button>
        </form>
      </section>
      {canOpenAdmin(user.role) && (
        <Link to="/{-$locale}/admin" params={localeParams(locale)} className="btn btn-secondary w-full">
          {t('account.admin')}
        </Link>
      )}
      {/* Apart from the forms, and quiet: leaving is never the main thing on this page. */}
      <div className="mt-8 border-t border-text/10 pt-6 text-center">
        <button
          type="button"
          className="text-sm font-semibold text-muted underline underline-offset-4 hover:text-text"
          disabled={busy}
          onClick={onSignOut}
        >
          {t('account.signOut')}
        </button>
      </div>
    </AuthCard>
  )
}
