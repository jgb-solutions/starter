import { Link } from '@tanstack/react-router'
import { lazy, Suspense, useRef } from 'react'
import { SITE } from '@__APP_SLUG__/core/site'
import { localeParams, useI18n } from '@/lib/i18n'
import { Icon } from './Icon'
import { JgbSolutionsLogo } from './JgbSolutionsLogo'
import { LanguageSwitcher } from './LanguageSwitcher'
import { NAV, type NavItem, PHONE_NAV_MAX } from './nav'

/**
 * The language switch runs only after the page is up (it reads the browser's languages), so its code
 * loads separately instead of weighing on every page's first download (the shell budget, check:bundle).
 */
const LanguageSwitch = lazy(() => import('./LanguageSwitch').then((m) => ({ default: m.LanguageSwitch })))

/**
 * Page frame: a skip link, the header, main content and the footer. The footer ends with
 * "A product of JGB Solutions" and the company logo: replace it with your own. Add the site's own
 * sections to the header and footer as the project grows (docs/LESSONS.md, "Text pages and the footer").
 */
export function Layout({ children }: { children: React.ReactNode }) {
  const { t, locale } = useI18n()
  return (
    <div className="min-h-screen flex flex-col">
      {/* Moves an unprefixed English page to the saved or browser language, once, in the browser. */}
      <Suspense fallback={null}>
        <LanguageSwitch />
      </Suspense>
      {/* First stop for keyboard users: jumps past the header (hidden until focused). */}
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[60] focus:rounded-full focus:bg-white focus:px-4 focus:py-2 focus:font-semibold focus:text-black"
      >
        {t('layout.skipToContent')}
      </a>
      <header className="border-b border-white/10">
        <div className="mx-auto max-w-5xl px-4 py-3 flex items-center justify-between gap-4">
          <Link to="/{-$locale}" params={localeParams(locale)} className="inline-flex min-h-11 items-center gap-2.5 text-lg font-bold">
            {/* The site's mark (public/favicon.svg): replace it with the real logo's icon. */}
            <img src="/favicon.svg" alt="" width={28} height={28} className="size-7" />
            {SITE.name}
          </Link>
          {NAV.length > 1 && <DesktopNav />}
        </div>
        {NAV.length > 1 && <PhoneNav />}
      </header>
      <main id="main" tabIndex={-1} className="flex-1 mx-auto w-full max-w-5xl px-4 py-10 outline-none">
        {children}
      </main>
      <footer className="border-t border-white/10">
        <div className="mx-auto max-w-5xl px-4 py-4 flex flex-wrap items-center gap-x-4 text-sm text-muted">
          <span>
            © <span suppressHydrationWarning>{new Date().getFullYear()}</span> {SITE.name}
          </span>
          {/* py-2: footer links are thumb-sized (36 px tall) without changing how they look. */}
          <Link to="/{-$locale}/privacy" params={localeParams(locale)} className="py-2 underline underline-offset-4">
            {t('layout.privacy')}
          </Link>
          <LanguageSwitcher />
        </div>
        <div className="border-t border-white/5 px-4 pb-8">
          <a
            href="https://jgb.solutions"
            target="_blank"
            rel="noopener"
            aria-label={t('layout.productOfJgb')}
            className="group mx-auto flex w-fit flex-col items-center gap-2 transition-opacity hover:opacity-90"
          >
            <span className="text-[11px] font-semibold uppercase tracking-[0.2em] text-muted">{t('layout.productOf')}</span>
            <JgbSolutionsLogo className="h-6 w-auto" />
          </a>
        </div>
      </footer>
    </div>
  )
}

const linkActive = (item: NavItem) => ({ exact: item.to === '/{-$locale}' })

/** From the sm breakpoint up: the sections to the right of the name, icon and label, 44 px tall. */
function DesktopNav() {
  const { t, locale } = useI18n()
  return (
    <nav aria-label={t('layout.mainNav')} className="hidden sm:block">
      <ul className="flex items-center gap-1">
        {NAV.map((item) => (
          <li key={item.to}>
            <Link
              to={item.to}
              params={localeParams(locale)}
              activeOptions={linkActive(item)}
              className="nav-link inline-flex min-h-11 items-center gap-2 rounded-xl px-3 text-sm font-semibold text-muted hover:text-text"
              style={{ '--nav-color': item.color } as React.CSSProperties}
            >
              <Icon name={item.icon} size={18} />
              {t(item.labelKey)}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  )
}

/**
 * Under sm: one row under the header with an equal column per section, so every section shows on a
 * phone (docs/LESSONS.md, "Lists, images and navigation"). Up to PHONE_NAV_MAX cells; with more
 * sections, the last cell is "More" and opens the rest in a native <dialog>.
 */
function PhoneNav() {
  const { t, locale } = useI18n()
  const dialog = useRef<HTMLDialogElement>(null)
  const overflow = NAV.length > PHONE_NAV_MAX
  const shown = overflow ? NAV.slice(0, PHONE_NAV_MAX - 1) : NAV
  const rest = overflow ? NAV.slice(PHONE_NAV_MAX - 1) : []
  const cell = 'nav-cell flex min-h-12 flex-col items-center justify-center gap-1 px-1 text-[11px] font-medium text-muted'
  return (
    <nav aria-label={t('layout.mainNav')} className="border-t border-white/5 sm:hidden">
      <ul className="grid" style={{ gridTemplateColumns: `repeat(${shown.length + (overflow ? 1 : 0)}, minmax(0, 1fr))` }}>
        {shown.map((item) => (
          <li key={item.to}>
            <Link
              to={item.to}
              params={localeParams(locale)}
              activeOptions={linkActive(item)}
              className={cell}
              style={{ '--nav-color': item.color } as React.CSSProperties}
            >
              <Icon name={item.icon} size={20} />
              <span className="max-w-full truncate">{t(item.shortLabelKey ?? item.labelKey)}</span>
            </Link>
          </li>
        ))}
        {overflow && (
          <li>
            <button type="button" className={`${cell} w-full`} onClick={() => dialog.current?.showModal()}>
              <Icon name="more" size={20} />
              <span>{t('layout.more')}</span>
            </button>
          </li>
        )}
      </ul>
      {overflow && (
        <dialog
          ref={dialog}
          aria-label={t('layout.moreSections')}
          className="nav-dialog"
          onClick={(e) => e.target === dialog.current && dialog.current?.close()}
        >
          <div className="flex items-center justify-between px-4 pt-4">
            <p className="font-bold">{t('layout.more')}</p>
            <button
              type="button"
              className="inline-flex size-11 items-center justify-center rounded-full"
              aria-label={t('layout.close')}
              onClick={() => dialog.current?.close()}
            >
              <Icon name="close" />
            </button>
          </div>
          <ul className="p-2">
            {rest.map((item) => (
              <li key={item.to}>
                <Link
                  to={item.to}
                  params={localeParams(locale)}
                  activeOptions={linkActive(item)}
                  className="nav-link flex min-h-12 items-center gap-3 rounded-xl px-3 font-semibold"
                  style={{ '--nav-color': item.color } as React.CSSProperties}
                  onClick={() => dialog.current?.close()}
                >
                  <Icon name={item.icon} />
                  {t(item.labelKey)}
                </Link>
              </li>
            ))}
          </ul>
        </dialog>
      )}
    </nav>
  )
}
