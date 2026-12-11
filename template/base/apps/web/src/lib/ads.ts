/** One request in AdSense's queue: `element` is the <ins> it must fill. */
export type AdRequest = { element: HTMLElement }

/**
 * Asks AdSense to fill this slot's own <ins>. A bare `push({})` fills whichever unfilled <ins> comes
 * next, and Google's own slotless <ins> took one of ours. Filled slots are
 * skipped: AdSense throws on those.
 */
export function requestAd<T extends { dataset: DOMStringMap }>(queue: Array<{ element: T }>, ad: T): boolean {
  if (ad.dataset.adsbygoogleStatus) return false
  queue.push({ element: ad })
  return true
}

/** What a person does and a page-loading robot doesn't: scroll, touch, click or type. */
export const INTERACTIONS = ['scroll', 'pointerdown', 'keydown', 'touchstart', 'wheel'] as const

const waiting = new WeakMap<EventTarget, Promise<void>>()

/**
 * Resolves on the first real interaction with `target` (the window), once per page load. Headless
 * browsers loaded about 183,000 pages in 30 days without ever scrolling or touching: ads wait
 * for this, so that traffic never reaches the AdSense account.
 */
export function firstInteraction(target: EventTarget): Promise<void> {
  const known = waiting.get(target)
  if (known) return known
  const promise = new Promise<void>((resolve) => {
    const done = () => {
      for (const name of INTERACTIONS) target.removeEventListener(name, done)
      resolve()
    }
    for (const name of INTERACTIONS) target.addEventListener(name, done, { passive: true })
  })
  waiting.set(target, promise)
  return promise
}

/** Whether the browser says it's driven by automation (WebDriver, Puppeteer, Playwright): no ads then. */
export function isAutomated(nav: { webdriver?: boolean } | undefined = typeof navigator === 'undefined' ? undefined : navigator): boolean {
  return nav?.webdriver === true
}

/** The IAB TCF v2 API (`window.__tcfapi`): only the call used here. */
export type TcfApi = (
  command: 'addEventListener',
  version: 2,
  callback: (data: { gdprApplies?: boolean; eventStatus?: string } | null, success: boolean) => void,
) => void

declare global {
  interface Window {
    /** The IAB TCF v2 API that Google's consent message (a certified CMP) adds for EEA, UK and Swiss visitors. */
    __tcfapi?: TcfApi
  }
}

/**
 * Settles once the consent message has an answer, so no ad is requested without a TC string
 * (AdSense's "Consent requirement: Low coverage", most EEA/UK/Swiss requests
 * had none). Called once the AdSense script has loaded. TCF's `tcloaded` (an answer
 * from an earlier visit), `useractioncomplete` (answered now) or `gdprApplies: false` (outside those
 * regions) settle it. No TCF API after 4 s (16 checks): Google shows no message on this page, so its
 * ads go ahead.
 */
export function waitForConsent(
  tcfApi: () => TcfApi | undefined = () => window.__tcfapi,
  later: (fn: () => void, ms: number) => unknown = setTimeout,
): Promise<void> {
  return new Promise((resolve) => {
    let checks = 0
    const check = () => {
      const api = tcfApi()
      if (api)
        api('addEventListener', 2, (data, ok) => {
          if (!ok || data?.gdprApplies === false || /^(tcloaded|useractioncomplete)$/.test(data?.eventStatus ?? '')) resolve()
        })
      else if (++checks > 16) resolve()
      else later(check, 250)
    }
    check()
  })
}
