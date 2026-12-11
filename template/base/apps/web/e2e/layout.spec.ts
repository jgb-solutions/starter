import { expect, open, test } from './fixtures'
import { LOCALES, localizedPath } from '@__APP_SLUG__/core/locales'
import { LOCALIZED_PAGES } from './pages'

/**
 * Phones: no page may be wider than the screen. A too-wide page makes mobile browsers zoom out
 * (the layout viewport grows to fit), which a plain "is there a horizontal scrollbar" check misses,
 * so this compares the page width with the device's screen width. Add every page type here.
 */
for (const path of [...LOCALIZED_PAGES.map((page) => page.url), ...LOCALES.map((locale) => localizedPath('/does-not-exist', locale))]) {
  test(`${path} fits a phone screen @mobile`, async ({ page }) => {
    await open(page, path)
    const { pageWidth, screenWidth } = await page.evaluate(() => ({
      pageWidth: document.documentElement.scrollWidth,
      screenWidth: window.screen.width,
    }))
    expect(pageWidth).toBeLessThanOrEqual(screenWidth)
  })
}
