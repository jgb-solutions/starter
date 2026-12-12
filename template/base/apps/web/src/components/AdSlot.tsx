import * as React from 'react'
import { ADSENSE, showsAds } from '@__APP_SLUG__/core/ads'
import { useT } from '@/lib/i18n'
import { type AdRequest, firstInteraction, isAutomated, requestAd, waitForConsent } from '@/lib/ads'

declare global {
  interface Window {
    /** AdSense's queue: each push names the <ins class="adsbygoogle"> to fill. */
    adsbygoogle?: AdRequest[]
  }
}

const adsenseScript = () => `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${ADSENSE.client}`

let scriptLoaded = () => {}
/** Settles once the AdSense script has loaded and its consent message has an answer (`waitForConsent`). */
const consent = new Promise<void>((resolve) => (scriptLoaded = resolve)).then(() => waitForConsent())

/** Adds the AdSense script once. Google's consent message for EEA, UK and Swiss visitors comes with it. */
function loadAdSense() {
  if (document.querySelector(`script[src="${adsenseScript()}"]`)) return
  const script = document.createElement('script')
  script.src = adsenseScript()
  script.async = true
  script.crossOrigin = 'anonymous'
  script.onload = scriptLoaded
  document.head.appendChild(script)
}

/**
 * Runs `fn` once the page has loaded and the browser is idle (or 3 s after load where
 * requestIdleCallback is missing), so AdSense's script never holds back the page's first paint.
 */
function whenIdle(fn: () => void) {
  const idle = () => {
    if ('requestIdleCallback' in window) window.requestIdleCallback(fn, { timeout: 5000 })
    else setTimeout(fn, 3000)
  }
  if (document.readyState === 'complete') idle()
  else window.addEventListener('load', idle, { once: true })
}

/**
 * One ad, responsive and full width (AdSense's "Make your ads full-width" advice): `data-ad-format="auto"`
 * lets AdSense size the ad for the column, and `data-full-width-responsive="true"` lets it span the
 * whole screen on phones. The box keeps a reserved minimum (280 px on phones, 250 px from `sm`), so the
 * page doesn't jump while the ad loads, nor when AdSense sets an unfilled slot to 0 px; an ad taller
 * than that can still grow the box. `format="multiplex"` is the grid at the end of long pages, its
 * space reserved by aspect ratio.
 *
 * Every page with a slot loads the AdSense script once the page has loaded and the browser is idle,
 * wherever the slot is, so EEA, UK and Swiss visitors get Google's consent message before any ad is
 * asked for. A slot is filled only after the visitor's first scroll, touch, click or key press, when
 * it comes near the screen and the consent message has an answer (filling straight
 * after adding the script sent requests with no TC string). Only on the production host with an
 * account (`showsAds`, packages/core/src/ads.ts). Elsewhere the empty box shows. Pass `when={false}`
 * on pages with too little content for ads (noindex pages, errors).
 */
export function AdSlot({
  when = true,
  className = '',
  format = 'display',
}: {
  when?: boolean
  className?: string
  format?: 'display' | 'multiplex'
}) {
  const t = useT()
  const adRef = React.useRef<HTMLModElement>(null)

  React.useEffect(() => {
    const ad = adRef.current
    if (!ad || !showsAds(window.location.hostname) || isAutomated()) return
    let cancelled = false
    whenIdle(loadAdSense)
    const observer = new IntersectionObserver(
      (entries) => {
        if (!entries.some((entry) => entry.isIntersecting)) return
        observer.disconnect()
        // A slot gone meanwhile (the visitor moved on) asks for nothing; a blocked script never settles.
        void consent.then(() => {
          if (!cancelled && ad.isConnected) requestAd((window.adsbygoogle ??= []), ad)
        })
      },
      { rootMargin: '300px 0px' },
    )
    // Watched only after the visitor's first interaction: page-loading robots never get an ad.
    void firstInteraction(window).then(() => {
      if (!cancelled) observer.observe(ad)
    })
    return () => {
      cancelled = true
      observer.disconnect()
    }
  }, [])

  if (!when) return null
  return (
    <aside aria-label={t('ads.label')} className={`flex flex-col gap-1.5 ${className}`} data-ad-slot-box>
      <span className="text-[11px] font-medium uppercase tracking-wider text-muted">{t('ads.label')}</span>
      {format === 'multiplex' && ADSENSE.multiplexSlot ? (
        // Height ÷ width measured on a real app: 3.2 below 380 px, 1.5 to 640, 0.6 to 1024, 0.5 beyond.
        <div className="aspect-[1/3.2] w-full rounded-xl bg-white/[0.03] min-[380px]:aspect-[2/3.1] sm:aspect-[5/3] lg:aspect-[2/1]">
          <ins
            ref={adRef}
            className="adsbygoogle block w-full"
            data-ad-client={ADSENSE.client}
            data-ad-slot={ADSENSE.multiplexSlot}
            data-ad-format="autorelaxed"
          />
        </div>
      ) : (
        <ins
          ref={adRef}
          className="adsbygoogle block !min-h-[280px] w-full rounded-xl bg-white/[0.03] sm:!min-h-[250px]"
          data-ad-client={ADSENSE.client}
          data-ad-slot={ADSENSE.displaySlot}
          data-ad-format="auto"
          data-full-width-responsive="true"
        />
      )}
    </aside>
  )
}
