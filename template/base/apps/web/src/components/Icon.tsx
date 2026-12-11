/**
 * The site's icons: one static sprite, `public/icons.svg`, with a `<symbol>` per icon. Pages refer
 * to it with `<use>`, so no icon path ships in the JavaScript or repeats in every page's HTML, and
 * the browser downloads the file once. Same origin: nothing to add to the Content-Security-Policy.
 *
 * To add an icon: a `<symbol id="name" viewBox="0 0 24 24">` in public/icons.svg (paths drawn with
 * `currentColor`), and its name here. e2e/icons.spec.ts fails when a name has no symbol.
 *
 *   <Icon name="whatsapp" />            20 px, the text colour
 *   <Icon name="chevron-right" size={16} className="text-brand" />
 */
export const ICON_NAMES = [
  'whatsapp',
  'facebook',
  'x',
  'telegram',
  'pinterest',
  'linkedin',
  'mail',
  'link',
  'share',
  'chevron-left',
  'chevron-right',
  'home',
  'search',
  'alert',
  'check',
  'sparkles',
  'list',
  'grid',
  'inbox',
  'more',
  'close',
] as const

export type IconName = (typeof ICON_NAMES)[number]

/** Bump when public/icons.svg changes, so browsers don't keep the old sprite. */
export const ICONS_URL = '/icons.svg?v=2'

export function Icon({ name, size = 20, className }: { name: IconName; size?: number; className?: string }) {
  return (
    <svg width={size} height={size} aria-hidden="true" focusable="false" className={className}>
      <use href={`${ICONS_URL}#${name}`} />
    </svg>
  )
}
