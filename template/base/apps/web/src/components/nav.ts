import type { MessageKey } from '@jgb-solutions/kit/i18n'
import type { LinkProps } from '@tanstack/react-router'
import type { Messages } from '@__APP_SLUG__/core/i18n'
import type { IconName } from './Icon'

export type NavItem = {
  /** The page's route, under the language segment: '/{-$locale}' (home), '/{-$locale}/pricing'. */
  to: NonNullable<LinkProps['to']>
  /** The label's key in the catalog (packages/core/src/messages/en.ts), so it is translated. */
  labelKey: MessageKey<Messages>
  /** For the phone row's narrow cells, when the label is long: its key in the catalog. */
  shortLabelKey?: MessageKey<Messages>
  icon: IconName
  /** The section's accent: a CSS colour, usually one of the theme's (var(--color-accent-1…3)). */
  color: string
}

/**
 * The site's sections, in the header. The header shows them only once there are two or more, so
 * the template ships with Home alone and looks unchanged. Add an entry per section as the site
 * grows: e2e/nav.spec.ts checks every one shows on a phone, 44 px tall or more.
 */
export const NAV: readonly NavItem[] = [{ to: '/{-$locale}', labelKey: 'nav.home', icon: 'home', color: 'var(--color-accent-1)' }]

/** Cells in the phone row; with more sections, the last cell is "More". */
export const PHONE_NAV_MAX = 5
