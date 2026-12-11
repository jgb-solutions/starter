import { test as base, expect, type Page } from '@playwright/test'
import { BASE_URL } from './env'

export const test = base.extend({
  /**
   * The production Content-Security-Policy is on during E2E runs (security-headers.ts). Any
   * violation in any test (a blocked script, image or request) fails that test.
   */
  page: async ({ page, browserName }, use) => {
    // WebKit applies `upgrade-insecure-requests` to http://127.0.0.1 (Chromium exempts loopback), so
    // the test server's scripts would be asked for over https and fail. Production is https, where
    // the directive changes nothing: drop only that directive, only in WebKit, only from our server.
    if (browserName === 'webkit') {
      await page.route(`${BASE_URL}/**`, async (route) => {
        const response = await route.fetch()
        const headers = response.headers()
        const csp = headers['content-security-policy']
        if (csp) headers['content-security-policy'] = csp.replace(/;\s*upgrade-insecure-requests\b/, '')
        await route.fulfill({ response, headers })
      })
    }
    const violations: string[] = []
    await page.exposeBinding('__reportCspViolation', (_source, text: string) => {
      violations.push(text)
    })
    await page.addInitScript(() => {
      document.addEventListener('securitypolicyviolation', (e) => {
        ;(window as unknown as { __reportCspViolation: (t: string) => void }).__reportCspViolation(
          `${e.violatedDirective} blocked ${e.blockedURI || '(inline)'} on ${location.pathname}`,
        )
      })
    })
    await use(page)
    expect(violations, 'Content-Security-Policy violations').toEqual([])
  },
})

export { expect }

/** Navigate and wait until React has hydrated (the server HTML alone isn't interactive yet). */
export async function open(page: Page, path: string) {
  await page.goto(path)
  await page.locator('html[data-hydrated]').waitFor({ state: 'attached' })
}
