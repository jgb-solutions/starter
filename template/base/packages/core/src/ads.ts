import { SITE } from './site'

/**
 * AdSense, off until the site has an approved account (docs/LESSONS.md, "Ads (AdSense)"). To turn
 * ads on: fill in the client and slot IDs, add the `google-adsense-account` meta tag, AdSense's
 * origins to security-headers.ts, and an Ads section to the privacy policy, in the same change.
 */
export const ADSENSE = {
  /** 'ca-pub-…'. Empty: no ads anywhere. */
  client: '' as string,
  /** The display unit's slot ID. */
  displaySlot: '' as string,
  /** The Multiplex unit's slot ID (the grid at the end of long pages); empty: a display ad there. */
  multiplexSlot: '' as string,
}

/** Ads load only on the production host, with an account: previews, localhost and E2E show the empty box. */
export function showsAds(hostname: string): boolean {
  return ADSENSE.client !== '' && hostname === new URL(SITE.url).hostname
}
