import { localizedPath } from '@__APP_SLUG__/core/locales'
import { createFileRoute, Link, redirect } from '@tanstack/react-router'
import { useState } from 'react'
import { authError, googleErrorText, safeRedirect } from '@__APP_SLUG__/core/auth-text'
import { signInReason, type SignInReason } from '@__APP_SLUG__/core/sign-in-reason'
import { AuthCard, Field, FormMessage, GoogleSignIn, PasskeySignIn } from '@/components/AuthCard'
import { SignInNotice } from '@/components/SignInNotice'
import { accountsOf, useAccountsT } from '@/lib/accounts-i18n'
import { localeParams, useI18n } from '@/lib/i18n'
import { afterSignIn, finishPending } from '@/lib/pending-action'
import { seo } from '@/lib/seo'
import { getViewer, googleSignInOn, signIn, startGoogleSignIn } from '@/server/account'

export const Route = createFileRoute('/{-$locale}/_accounts/sign-in')({
  // Every key optional, so a link to sign-in needs no `search`. `reason` says why (SignInNotice);
  // `error` is what Google's redirect brought back (only known codes are ever shown).
  validateSearch: (search: Record<string, unknown>): { redirect?: string; reason?: SignInReason; error?: string } => ({
    redirect: safeRedirect(search.redirect),
    reason: signInReason(search.reason),
    error: typeof search.error === 'string' ? search.error.slice(0, 100) : undefined,
  }),
  beforeLoad: async ({ search, context }) => {
    const viewer = await getViewer()
    if (viewer.user) throw redirect({ href: search.redirect ?? localizedPath('/account', context.i18n.locale) })
  },
  loader: async () => ({ google: await googleSignInOn() }),
  head: ({ match }) => {
    const t = accountsOf(match.context.accounts)
    return seo({
      title: t('signIn.title'),
      description: t('signIn.description'),
      path: '/sign-in',
      noindex: true,
      locale: match.context.i18n.locale,
    })
  },
  component: SignIn,
})

function SignIn() {
  const t = useAccountsT()
  const { locale } = useI18n()
  const { redirect: next, reason, error: googleError } = Route.useSearch()
  const { google } = Route.useLoaderData()
  // Only a site with Google can get Google's refusals; elsewhere `?error=` is ignored.
  const [error, setError] = useState<string | null>((google ? googleErrorText(t, googleError) : undefined) ?? null)
  const [busy, setBusy] = useState(false)
  const done = next ?? localizedPath('/account', locale)

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const form = new FormData(e.currentTarget)
    setBusy(true)
    setError(null)
    try {
      const result = await signIn({ data: { login: String(form.get('login')), password: String(form.get('password')), redirect: next } })
      // Finish what the visitor tried, then a full load so every part of the page sees the new session
      // (the page says it's done: DoneToastGate).
      if (result.ok) return window.location.assign(afterSignIn(done, await finishPending(reason)))
      else setError(authError(t, result.code))
    } catch {
      setError(authError(t, 'fallback'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <AuthCard
      title={t('signIn.title')}
      footer={
        <>
          {t('signIn.noAccount')}{' '}
          <Link
            to="/{-$locale}/sign-up"
            params={localeParams(locale)}
            search={{ redirect: next, reason }}
            className="font-semibold underline underline-offset-4"
          >
            {t('signIn.createOne')}
          </Link>
        </>
      }
    >
      <SignInNotice reason={reason} />
      {error && <FormMessage kind="error">{error}</FormMessage>}
      {google && (
        <GoogleSignIn
          start={() => startGoogleSignIn({ data: { redirect: next, locale } })}
          onError={(code) => setError(authError(t, code))}
        />
      )}
      <PasskeySignIn
        onDone={async () => window.location.assign(afterSignIn(done, await finishPending(reason)))}
        onError={(code) => setError(authError(t, code))}
      />
      <form method="post" onSubmit={onSubmit} noValidate>
        <Field label={t('fields.login')} name="login" autoComplete="username" autoCapitalize="none" spellCheck={false} required />
        <Field label={t('fields.password')} name="password" type="password" autoComplete="current-password" required />
        <button type="submit" className="btn w-full" disabled={busy}>
          {t('signIn.submit')}
        </button>
      </form>
      <p className="mt-4 text-center text-sm text-muted">{t('signIn.forgot')}</p>
    </AuthCard>
  )
}
