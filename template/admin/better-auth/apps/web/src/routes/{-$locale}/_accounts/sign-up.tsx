import { localizedPath } from '@__APP_SLUG__/core/locales'
import { createFileRoute, Link, redirect } from '@tanstack/react-router'
import { useState } from 'react'
import { authError, safeRedirect, signUpProblem } from '@__APP_SLUG__/core/auth-text'
import { PASSWORD_MAX, PASSWORD_MIN, USERNAME_MAX, USERNAME_MIN } from '@__APP_SLUG__/core/roles'
import { signInReason, type SignInReason } from '@__APP_SLUG__/core/sign-in-reason'
import { AuthCard, Field, FormMessage, GoogleSignIn } from '@/components/AuthCard'
import { SignInNotice } from '@/components/SignInNotice'
import { accountsOf, useAccountsT } from '@/lib/accounts-i18n'
import { localeParams, useI18n } from '@/lib/i18n'
import { afterSignIn, finishPending } from '@/lib/pending-action'
import { seo } from '@/lib/seo'
import { getViewer, googleSignInOn, signUp, startGoogleSignIn } from '@/server/account'

export const Route = createFileRoute('/{-$locale}/_accounts/sign-up')({
  // Carried over from sign-in: why the visitor is here, and where to go once signed in.
  validateSearch: (search: Record<string, unknown>): { redirect?: string; reason?: SignInReason } => ({
    redirect: safeRedirect(search.redirect),
    reason: signInReason(search.reason),
  }),
  beforeLoad: async ({ search, context }) => {
    const viewer = await getViewer()
    if (viewer.user) throw redirect({ href: search.redirect ?? localizedPath('/account', context.i18n.locale) })
  },
  loader: async () => ({ google: await googleSignInOn() }),
  head: ({ match }) => {
    const t = accountsOf(match.context.accounts)
    return seo({
      title: t('signUp.title'),
      description: t('signUp.description'),
      path: '/sign-up',
      noindex: true,
      locale: match.context.i18n.locale,
    })
  },
  component: SignUp,
})

function SignUp() {
  const t = useAccountsT()
  const { locale } = useI18n()
  const { redirect: next, reason } = Route.useSearch()
  const { google } = Route.useLoaderData()
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const form = new FormData(e.currentTarget)
    const fields = {
      username: String(form.get('username')),
      email: String(form.get('email')).trim(),
      password: String(form.get('password')),
    }
    const problem = signUpProblem(fields)
    if (problem) return setError(authError(t, problem))
    setBusy(true)
    setError(null)
    try {
      const { email, ...rest } = fields
      const result = await signUp({ data: { ...rest, ...(email ? { email } : {}) } })
      // Signed in at once (no confirmation email): finish what the visitor tried, then a full load.
      if (result.ok) return window.location.assign(afterSignIn(next ?? localizedPath('/account', locale), await finishPending(reason)))
      else setError(authError(t, result.code))
    } catch {
      // The form was checked above (signUpProblem); the server's own messages are English only.
      setError(authError(t, 'fallback'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <AuthCard
      title={t('signUp.title')}
      footer={
        <>
          {t('signUp.haveAccount')}{' '}
          <Link
            to="/{-$locale}/sign-in"
            params={localeParams(locale)}
            search={{ redirect: next, reason }}
            className="font-semibold underline underline-offset-4"
          >
            {t('signUp.signIn')}
          </Link>
        </>
      }
    >
      <SignInNotice reason={reason} />
      {error && <FormMessage kind="error">{error}</FormMessage>}
      {google && (
        <>
          <GoogleSignIn
            start={() => startGoogleSignIn({ data: { redirect: next, locale } })}
            onError={(code) => setError(authError(t, code))}
          />
          <p className="my-5 text-center text-xs uppercase tracking-widest text-muted">{t('signIn.or')}</p>
        </>
      )}
      <form method="post" onSubmit={onSubmit} noValidate>
        <Field
          label={t('fields.username')}
          name="username"
          autoComplete="username"
          autoCapitalize="none"
          spellCheck={false}
          required
          minLength={USERNAME_MIN}
          maxLength={USERNAME_MAX}
          hint={t('fields.usernameHint', { min: USERNAME_MIN, max: USERNAME_MAX })}
        />
        <Field label={t('fields.email')} name="email" type="email" autoComplete="email" hint={t('fields.emailHint')} />
        <Field
          label={t('fields.password')}
          name="password"
          type="password"
          autoComplete="new-password"
          required
          minLength={PASSWORD_MIN}
          maxLength={PASSWORD_MAX}
          hint={t('fields.passwordHint', { min: PASSWORD_MIN })}
        />
        <button type="submit" className="btn w-full" disabled={busy}>
          {t('signUp.submit')}
        </button>
      </form>
    </AuthCard>
  )
}
