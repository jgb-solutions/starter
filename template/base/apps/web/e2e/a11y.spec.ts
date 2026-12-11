import AxeBuilder from '@axe-core/playwright'
import { expect, open, test } from './fixtures'
import { LOCALES, localizedPath } from '@__APP_SLUG__/core/locales'
import { LOCALIZED_PAGES } from './pages'

/** Automated accessibility checks (axe): no serious or critical WCAG A/AA violations, including contrast. */
for (const path of [...LOCALIZED_PAGES.map((page) => page.url), ...LOCALES.map((locale) => localizedPath('/does-not-exist', locale))]) {
  test(`no serious accessibility issues on ${path}`, async ({ page }) => {
    await open(page, path)
    const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze()
    const serious = results.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical')
    expect(serious.map((v) => `${v.id}: ${v.help} → ${v.nodes.map((n) => n.target.join(' ')).join(' | ')}`)).toEqual([])
  })
}
