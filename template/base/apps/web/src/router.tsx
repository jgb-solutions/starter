import { createRouter } from '@tanstack/react-router'
import { ErrorMessage, NotFoundMessage } from './components/PageMessage'
import { requestNonce } from './lib/csp-nonce'
import { setOpening } from './lib/new-build'
import { routeTree } from './routeTree.gen'

export function getRouter() {
  const router = createRouter({
    routeTree,
    scrollRestoration: true,
    // Pointing at or touching a link starts loading that page (code and data), so it usually opens
    // instantly (docs/LESSONS.md, "The router").
    defaultPreload: 'intent',
    // A page that fails (its loader throws, its code doesn't load) shows the message inside the root's
    // <Outlet />, so the header and footer stay and "Try again" can reload it (docs/LESSONS.md).
    defaultErrorComponent: ErrorMessage,
    defaultNotFoundComponent: NotFoundMessage,
    // Every script the page renders carries this response's nonce (security-headers.ts).
    ssr: { nonce: requestNonce() },
  })
  // A missing build file after a deploy opens the page the visitor was going to (lib/new-build.ts).
  if (typeof window !== 'undefined') {
    router.subscribe('onBeforeNavigate', (event) => setOpening(event.toLocation.href))
    router.subscribe('onResolved', () => setOpening(null))
  }
  return router
}
