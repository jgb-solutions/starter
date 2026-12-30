import type { Page } from '@playwright/test'
import { freshUsername, signIn, signUpByApi, t } from './auth-helpers'
import { BASE_URL } from './env'
import { expect, test } from './fixtures'

/**
 * A form sent before the page's code is up (a quick press on a slow connection) goes out as plain HTML says. Without `method="post"`
 * that is a GET, and the password ends up in the address, the browser's history and the logs. Scripts are off here: the same moment.
 */
const SECRET = 'e2e-only-secret-1234'

/** Every password field filled, the form sent, and everything the browser asked for. */
async function sendAsIs(page: Page, path: string) {
  const asked: { method: string; url: string }[] = []
  await page.goto(path)
  page.on('request', (request) => asked.push({ method: request.method(), url: request.url() }))
  const form = page.locator('form').filter({ has: page.locator('input[type="password"]') })
  await expect(form, path).toHaveCount(1)
  for (const input of await form.locator('input').all()) await input.fill(SECRET)
  await Promise.all([page.waitForRequest((request) => request.isNavigationRequest()), form.locator('button[type="submit"]').click()])
  await page.waitForLoadState()
  expect(asked[0], path).toEqual({ method: 'POST', url: `${BASE_URL}${path}` })
  expect(asked.filter(({ url }) => url.includes(SECRET))).toEqual([])
  expect(page.url()).not.toContain(SECRET)
}

test('sign-in and sign-up never put the password in the address', async ({ browser }) => {
  const context = await browser.newContext({ baseURL: BASE_URL, javaScriptEnabled: false })
  const page = await context.newPage()
  for (const path of ['/sign-in', '/sign-up']) await sendAsIs(page, path)
  await context.close()
})

test('nor does the password change on the account page', async ({ page, browser }) => {
  const username = freshUsername('noscript')
  await signUpByApi({ username, password: SECRET })
  await signIn(page, username, SECRET)
  await expect(page.getByRole('heading', { level: 1, name: t('account.title') })).toBeVisible()
  const context = await browser.newContext({
    baseURL: BASE_URL,
    javaScriptEnabled: false,
    storageState: await page.context().storageState(),
  })
  await sendAsIs(await context.newPage(), '/account')
  await context.close()
})
