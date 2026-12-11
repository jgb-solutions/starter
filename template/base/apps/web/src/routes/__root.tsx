/// <reference types="vite/client" />
import { type ErrorComponentProps, HeadContent, Outlet, Scripts, createRootRoute, useRouterState } from '@tanstack/react-router'
import { TanStackRouterDevtools } from '@tanstack/react-router-devtools'
import * as React from 'react'
import { SITE } from '@__APP_SLUG__/core/site'
import appCss from '../styles/globals.css?url'
import { Layout } from '@/components/Layout'
import { NavigationProgress } from '@/components/NavigationProgress'
import { errorTitle, ErrorMessage, notFoundTitle, NotFoundMessage } from '@/components/PageMessage'
import { VisitorMetrics } from '@/components/VisitorMetrics'
import { type Translator } from '@jgb-solutions/kit/i18n'
import { localeFromPath } from '@__APP_SLUG__/core/locales'
import type { Messages } from '@__APP_SLUG__/core/i18n'
import { i18nFor, i18nOf } from '@/lib/i18n'

export const Route = createRootRoute({
  // The page's language, from its address, and its catalog (one per language, loaded once): every
  // page, the frame and the 404 read it with useT() (src/lib/i18n.ts, docs/I18N.md).
  beforeLoad: async ({ location }) => ({ i18n: await i18nFor(location.pathname) }),
  component: RootComponent,
  head: ({ match, matches }) => {
    const { t } = i18nOf(match.context.i18n)
    return {
      meta: [
        { charSet: 'utf-8' },
        { name: 'viewport', content: 'width=device-width, initial-scale=1' },
        // The phone's browser bar takes the page colour (keep in step with --color-page in globals.css).
        { name: 'theme-color', content: THEME_COLOR },
        // Fallbacks only: every page sets its own with seo() (src/lib/seo.ts). A missing or failed page
        // has none, so it gets its own title here.
        { title: fallbackTitle(t, matches) },
        { name: 'description', content: t('site.description') },
        // A missing page is never indexed (its status is 404 too).
        ...(isMissing(matches) ? [{ name: 'robots', content: 'noindex, follow' }] : []),
      ],
      links: [
        { rel: 'stylesheet', href: appCss },
        // From branding/icon.svg by `bun run brand:assets` (apps/web/scripts/brand-assets.ts).
        { rel: 'icon', href: '/favicon.ico', sizes: '48x48' },
        { rel: 'icon', href: '/favicon.svg', type: 'image/svg+xml' },
        { rel: 'apple-touch-icon', href: '/apple-touch-icon.png' },
        { rel: 'manifest', href: '/site.webmanifest' },
      ],
    }
  },
  shellComponent: RootDocument,
  notFoundComponent: NotFoundMessage,
  errorComponent: RootError,
})

/** --color-page in globals.css, as hex (theme-color takes any CSS colour, but older browsers want hex). */
const THEME_COLOR = '#070d1a'

type MatchState = { status: string; _notFound?: boolean }

const isMissing = (matches: readonly MatchState[]) => matches.some((match) => match.status === 'notFound' || match._notFound)

function fallbackTitle(t: Translator<Messages>, matches: readonly MatchState[]) {
  if (isMissing(matches)) return notFoundTitle(t)
  if (matches.some((match) => match.status === 'error')) return errorTitle(t)
  return SITE.name
}

function RootComponent() {
  // Marks the page as interactive (end-to-end tests wait for it before typing or clicking).
  React.useEffect(() => {
    document.documentElement.dataset.hydrated = 'true'
  }, [])
  // The page frame (header, footer) is mounted once here and stays mounted while client navigation
  // swaps only the page inside <main>: pages render their own content, never <Layout> (docs/LESSONS.md).
  return (
    <>
      {/* A thin bar at the top while a slow page or its data loads; fast loads show nothing. */}
      <NavigationProgress />
      <Layout>
        <Outlet />
      </Layout>
    </>
  )
}

/**
 * The root itself failed (rare: pages fail inside the frame through the router's defaultErrorComponent).
 * The message is still wrapped in the frame, so visitors keep the header and footer.
 */
function RootError(props: ErrorComponentProps) {
  return (
    <Layout>
      <ErrorMessage {...props} />
    </Layout>
  )
}

function RootDocument({ children }: { children: React.ReactNode }) {
  return (
    <html lang={useRouterState({ select: (state) => localeFromPath(state.location.pathname) })}>
      <head>
        <HeadContent />
      </head>
      <body>
        {children}
        {import.meta.env.DEV && <TanStackRouterDevtools position="bottom-right" />}
        <VisitorMetrics />
        <Scripts />
      </body>
    </html>
  )
}
