import { useRouterState } from '@tanstack/react-router'
import * as React from 'react'
import { useT } from '@/lib/i18n'

/** A load shorter than this never shows the bar. */
const SHOW_AFTER_MS = 200
/** Once shown, the bar stays at least this long, so it never flickers. */
const MIN_VISIBLE_MS = 300
/** Completing to 100% and fading out (matches .nav-progress in styles/globals.css). */
const FINISH_MS = 400

type Phase = 'idle' | 'loading' | 'done'

/**
 * A thin bar at the top of the viewport while a page or its data loads (docs/LESSONS.md, "Routes and
 * the page frame"). Driven by the router: navigations, preloads turned into navigations, and
 * `router.invalidate()`. Fast loads (under SHOW_AFTER_MS) show nothing. It creeps toward 90% while
 * waiting, completes to 100% when the load ends, then fades. Fixed position, so it never moves the
 * layout (CLS stays 0); with reduced motion it's a static bar.
 *
 * Apps with TanStack Query also cover in-page loads: `<NavigationProgress busy={useIsFetching() > 0} />`.
 */
export function NavigationProgress({ busy = false }: { busy?: boolean }) {
  const t = useT()
  const routerBusy = useRouterState({ select: (s) => s.status === 'pending' || s.isLoading })
  const active = routerBusy || busy

  const [phase, setPhase] = React.useState<Phase>('idle')
  const shownAt = React.useRef(0)
  // The first load is the server's HTML being hydrated: the page is already on screen, so no bar
  // until the router has been idle once.
  const settled = React.useRef(false)
  const bar = React.useRef<HTMLDivElement>(null)

  React.useEffect(() => {
    if (!routerBusy) settled.current = true
    if (active && settled.current) {
      if (phase === 'loading') return
      // A new load while the last one fades out picks the bar up again at once.
      const timer = setTimeout(
        () => {
          shownAt.current = performance.now()
          setPhase('loading')
        },
        phase === 'done' ? 0 : SHOW_AFTER_MS,
      )
      return () => clearTimeout(timer)
    }
    if (phase !== 'loading') return
    const timer = setTimeout(() => setPhase('done'), Math.max(0, MIN_VISIBLE_MS - (performance.now() - shownAt.current)))
    return () => clearTimeout(timer)
  }, [active, routerBusy, phase])

  React.useEffect(() => {
    if (phase !== 'done') return
    const timer = setTimeout(() => setPhase('idle'), FINISH_MS)
    return () => clearTimeout(timer)
  }, [phase])

  React.useLayoutEffect(() => {
    // Start from 0, then let the CSS transition creep toward 90% (a reflow between the two states).
    const element = bar.current
    if (phase !== 'loading' || !element) return
    element.dataset.state = 'start'
    element.getBoundingClientRect()
    element.dataset.state = 'loading'
  }, [phase])

  React.useEffect(() => {
    const main = document.getElementById('main')
    if (!main) return
    if (phase === 'loading') main.setAttribute('aria-busy', 'true')
    else main.removeAttribute('aria-busy')
  }, [phase])

  if (phase === 'idle') return null
  return (
    <div role="progressbar" aria-label={t('layout.loadingPage')} className="nav-progress">
      <div ref={bar} className="nav-progress-bar" data-state={phase === 'done' ? 'done' : 'loading'} />
    </div>
  )
}
