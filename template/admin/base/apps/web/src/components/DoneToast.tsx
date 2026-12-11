import { useEffect, useState } from 'react'
import { doneAction } from '@__APP_SLUG__/core/sign-in-text'
import { type AccountsContext, accountsFor, accountsOf } from '@/lib/accounts-i18n'
import { useI18n, useT } from '@/lib/i18n'

const SHOW_MS = 6000

/**
 * "You're signed in." (or the project's "Saved to your favorites.") after sign-in finished what the
 * visitor tried, in the page's language. Loaded only when the page was reached with `#done=…`
 * (DoneToastGate); only the allow-listed values show anything. It closes by itself or with its button.
 * It can appear on any page, outside the accounts layout, so it loads the accounts catalog itself
 * and shows nothing until it has it.
 */
export function DoneToast({ value }: { value: string }) {
  const action = doneAction(value)
  const t = useT()
  const { locale } = useI18n()
  const [open, setOpen] = useState(true)
  const [accounts, setAccounts] = useState<AccountsContext | null>(null)

  useEffect(() => {
    let current = true
    void accountsFor(locale).then((loaded) => {
      if (current) setAccounts(loaded)
    })
    return () => {
      current = false
    }
  }, [locale])

  useEffect(() => {
    const timer = setTimeout(() => setOpen(false), SHOW_MS)
    return () => clearTimeout(timer)
  }, [])

  if (!action || !open || !accounts) return null
  return (
    <div
      role="status"
      data-testid="done-toast"
      className="fixed inset-x-4 bottom-4 z-50 mx-auto flex max-w-sm items-center gap-3 rounded-xl bg-surface px-4 py-3 text-sm font-semibold shadow-lg ring-1 ring-brand/40"
    >
      <span className="flex-1">{accountsOf(accounts)(`done.${action}`)}</span>
      <button type="button" className="rounded px-2 py-1 text-muted hover:text-text" onClick={() => setOpen(false)}>
        {t('layout.close')}
      </button>
    </div>
  )
}
