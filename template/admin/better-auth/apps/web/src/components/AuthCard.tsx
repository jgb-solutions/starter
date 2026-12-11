import { useState } from 'react'
import { useAccountsT } from '@/lib/accounts-i18n'
import { signInWithPasskey } from '@/lib/passkey'

/**
 * The sign-in and account pages' card, centered. The root route already renders the page frame
 * (`<Layout>`, docs/LESSONS.md): pages never render it again.
 */
export function AuthCard({ title, children, footer }: { title: string; children: React.ReactNode; footer?: React.ReactNode }) {
  return (
    <div className="mx-auto w-full max-w-md">
      <div className="rounded-2xl bg-surface p-6 sm:p-8">
        <h1 className="mb-6 text-2xl font-black">{title}</h1>
        {children}
      </div>
      {footer && <div className="mt-6 text-center text-sm text-muted">{footer}</div>}
    </div>
  )
}

/** A labelled input; `hint` shows under it. */
export function Field({
  label,
  hint,
  ...input
}: React.InputHTMLAttributes<HTMLInputElement> & { label: string; hint?: string; name: string }) {
  const id = `field-${input.name}`
  return (
    <div className="mb-4">
      <label htmlFor={id} className="mb-1.5 block text-sm font-semibold">
        {label}
      </label>
      <input id={id} className="input" aria-describedby={hint ? `${id}-hint` : undefined} {...input} />
      {hint && (
        <p id={`${id}-hint`} className="mt-1 text-xs text-muted">
          {hint}
        </p>
      )}
    </div>
  )
}

export function FormMessage({ kind, children }: { kind: 'error' | 'success'; children: React.ReactNode }) {
  return (
    <p
      role={kind === 'error' ? 'alert' : 'status'}
      className={`mb-4 rounded-xl border px-3 py-2 text-sm ${kind === 'error' ? 'border-red-500/50 bg-red-500/10' : 'border-emerald-500/50 bg-emerald-500/10'}`}
    >
      {children}
    </p>
  )
}

/** "Sign in with a passkey", then "or" above the password form. `onError` gets the code to word. */
export function PasskeySignIn({ onDone, onError }: { onDone: () => Promise<void> | void; onError: (code: string) => void }) {
  const t = useAccountsT()
  const [busy, setBusy] = useState(false)

  async function go() {
    setBusy(true)
    try {
      const result = await signInWithPasskey()
      if (result.ok) return await onDone()
      onError(result.code)
    } catch {
      onError('fallback')
    }
    setBusy(false)
  }

  return (
    <>
      <button type="button" className="btn w-full" disabled={busy} onClick={go}>
        {t('signIn.passkey')}
      </button>
      <p className="my-5 text-center text-xs uppercase tracking-widest text-muted">{t('signIn.or')}</p>
    </>
  )
}

/** Google's "G" mark, in its own colours (Google's sign-in branding rules). Decorative: the button names itself. */
export function GoogleMark() {
  return (
    <svg viewBox="0 0 48 48" width="18" height="18" aria-hidden="true" focusable="false">
      <path
        fill="#EA4335"
        d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
      />
      <path
        fill="#4285F4"
        d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
      />
      <path
        fill="#FBBC05"
        d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
      />
      <path
        fill="#34A853"
        d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
      />
    </svg>
  )
}

/** Google's light button style: white, a grey outline, dark text and the G. */
export const GOOGLE_BUTTON = 'btn w-full bg-white text-[#1f1f1f] ring-1 ring-[#747775] ring-inset'

/**
 * "Continue with Google" (only on when the server has Google's keys: `googleSignInOn`), then "or"
 * above the rest. `start` returns the address of Google's consent page; the page goes there.
 */
export function GoogleSignIn({
  start,
  onError,
}: {
  start: () => Promise<{ ok: true; url: string } | { ok: false; code: string }>
  onError: (code: string) => void
}) {
  const t = useAccountsT()
  const [busy, setBusy] = useState(false)

  async function go() {
    setBusy(true)
    try {
      const result = await start()
      if (result.ok) return window.location.assign(result.url)
      onError(result.code)
    } catch {
      onError('fallback')
    }
    setBusy(false)
  }

  return (
    <button type="button" className={`${GOOGLE_BUTTON} mb-3`} disabled={busy} onClick={go}>
      <GoogleMark />
      {t('signIn.google')}
    </button>
  )
}
