import { type ErrorComponentProps, Link, useRouter } from '@tanstack/react-router'
import * as React from 'react'
import type { Translator } from '@jgb-solutions/kit/i18n'
import type { Messages } from '@__APP_SLUG__/core/i18n'
import { SITE } from '@__APP_SLUG__/core/site'
import { reportError } from '@/lib/error-reporting'
import { localeParams, useI18n } from '@/lib/i18n'

/** The warning sign above an error's title. */
const ERROR_ICON = 'M12 3 2 20h20L12 3Zm0 6v5m0 3v.01'

/**
 * The 404 and error message, rendered inside the page frame (the header and footer stay, docs/LESSONS.md,
 * "Error pages"). `retry` adds a "Try again" button beside "Back home".
 *
 * A missing page gets the starter's 404 drawing: "404" whose zero is a compass with a needle that can't
 * find north (`.nf-404` in globals.css: CSS only, no image, still for reduced motion). It's a
 * placeholder like the home page: give each site its own idea in its own colours (a TV with no
 * signal; docs/LESSONS.md, "404 pages").
 */
export function PageMessage({ kind, title, body, retry }: { kind: 'missing' | 'error'; title: string; body: string; retry?: () => void }) {
  const { t, locale } = useI18n()
  return (
    <div className="text-center py-16" role={kind === 'error' ? 'alert' : undefined}>
      {kind === 'missing' ? (
        <p className="nf-404" aria-hidden="true">
          4<i />4
        </p>
      ) : (
        <svg
          aria-hidden="true"
          viewBox="0 0 24 24"
          width="48"
          height="48"
          className="mx-auto mb-6 text-brand"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.75"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d={ERROR_ICON} />
        </svg>
      )}
      <h1 className="text-4xl font-black mb-4">{title}</h1>
      <p className="mx-auto mb-8 max-w-md text-lg text-pretty text-muted">{body}</p>
      <div className="flex flex-wrap justify-center gap-3">
        {retry && (
          <button type="button" className="btn" onClick={retry}>
            {t('messages.retry')}
          </button>
        )}
        <Link to="/{-$locale}" params={localeParams(locale)} className={retry ? 'btn btn-secondary' : 'btn'}>
          {t('messages.home')}
        </Link>
      </div>
    </div>
  )
}

/** The tab titles of the error and 404 pages, in the page's language (`t` from the root route's context). */
export const errorTitle = (t: Translator<Messages>) => `${t('messages.errorTitle')} · ${SITE.name}`
export const notFoundTitle = (t: Translator<Messages>) => `${t('messages.notFoundTitle')} · ${SITE.name}`

export function NotFoundMessage() {
  const t = useI18n().t
  return <PageMessage kind="missing" title={t('messages.notFoundTitle')} body={t('messages.notFoundBody')} />
}

/**
 * A page that failed to load (its loader threw, or its code didn't arrive). Set as the router's
 * `defaultErrorComponent`, so it renders inside the root's <Outlet /> and the frame stays. "Try again"
 * reloads the page's data and code (`router.invalidate()` also clears the error).
 */
export function ErrorMessage({ error, reset }: ErrorComponentProps) {
  const router = useRouter()
  const t = useI18n().t
  // After a deploy, the error may be the tab's old code: load the new build instead (lib/build-check.ts,
  // loaded only here).
  React.useEffect(() => {
    void import('@/lib/build-check')
      .then((check) => check.reloadIfNewBuild())
      .then(
        (reloading) => reloading || reportError(error),
        () => reportError(error),
      )
  }, [error])
  const title = errorTitle(t)
  // A failure after a client navigation doesn't re-run the root's head(), so the tab would keep the
  // last page's title: name it here, and give the title back when the message goes.
  React.useEffect(() => {
    const previous = document.title
    document.title = title
    return () => {
      document.title = previous
    }
  }, [title])
  return (
    <PageMessage
      kind="error"
      title={t('messages.errorTitle')}
      body={import.meta.env.DEV && error instanceof Error ? error.message : t('messages.errorBody')}
      retry={() => {
        reset()
        void router.invalidate()
      }}
    />
  )
}
