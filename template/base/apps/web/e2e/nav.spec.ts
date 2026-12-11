import { createTranslator } from '@jgb-solutions/kit/i18n'
import { en } from '@__APP_SLUG__/core/messages/en'
import { NAV, PHONE_NAV_MAX } from '../src/components/nav'
import { expect, open, test } from './fixtures'

/**
 * The header's sections (src/components/nav.ts) all show on a phone, each a full-size target, with
 * the current one marked. With a single section (the template as shipped) the header shows none.
 */
test('every section shows on a phone, 44 px tall or more @mobile', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await open(page, '/')
  const t = createTranslator('en', en)
  const nav = page.getByRole('navigation', { name: t('layout.mainNav') })
  if (NAV.length < 2) {
    await expect(nav).toHaveCount(0)
    return
  }
  const shown = NAV.length > PHONE_NAV_MAX ? NAV.slice(0, PHONE_NAV_MAX - 1) : NAV
  for (const item of shown) {
    const link = nav.getByRole('link', { name: t(item.shortLabelKey ?? item.labelKey) })
    await expect(link).toBeInViewport()
    expect((await link.boundingBox())?.height).toBeGreaterThanOrEqual(44)
  }
  if (NAV.length > PHONE_NAV_MAX) await expect(nav.getByRole('button', { name: t('layout.more') })).toBeInViewport()
  await expect(nav.locator('[aria-current="page"]')).toHaveCount(1)
})
