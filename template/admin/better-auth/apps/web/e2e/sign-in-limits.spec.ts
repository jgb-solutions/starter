/**
 * The website's sign-in refuses after too many wrong passwords. The E2E server counts only the tests that
 * bring their own stand-in address, so this one can't slow the others down.
 */
import { expect, test } from './fixtures'
import { freshUsername, signIn, signUpByApi, t } from './auth-helpers'
import { BASE_URL } from './env'

const address = () => `2001:db8:${Math.floor(Math.random() * 65_535).toString(16)}::1`
const HERE = { 'x-e2e-address': address() }
test.use({ extraHTTPHeaders: HERE })

test('wrong passwords are refused after a few, and the right one works after the wait', async ({ page, context }) => {
  test.setTimeout(180_000)
  const [owner, other] = [freshUsername('limited'), freshUsername('neighbour')]
  const password = 'a-long-enough-password'
  for (const username of [owner, other]) expect((await signUpByApi({ username, password })).status).toBe(200)

  const attempt = async (username: string, secret: string) => {
    await context.clearCookies()
    await signIn(page, username, secret)
  }
  // Signing in rightly never uses up anything.
  for (let i = 0; i < 12; i++) {
    await attempt(owner, password)
    await page.waitForURL(/\/account$/)
  }
  const alert = page.getByRole('alert')
  for (let i = 0; i < 10; i++) {
    await attempt(owner, 'not-the-right-password')
    await expect(alert).toHaveText(t('errors.INVALID_USERNAME_OR_PASSWORD'))
  }
  // Refused now, also with the right password, and for another account from this address.
  for (const [username, secret] of [
    [owner, 'not-the-right-password'],
    [owner, password],
    [other, password],
  ] as const) {
    await attempt(username, secret)
    await expect(alert).toHaveText(t('errors.TOO_MANY_REQUESTS'))
  }
  // The owner elsewhere isn't held up by what this address did.
  await context.setExtraHTTPHeaders({ 'x-e2e-address': address() })
  await attempt(owner, password)
  await page.waitForURL(/\/account$/)
  // And here, the wait is short.
  await context.setExtraHTTPHeaders(HERE)
  await page.waitForTimeout(61_000)
  await attempt(owner, password)
  await page.waitForURL(/\/account$/)
})

test('another website cannot post to sign-in', async ({ request }) => {
  const response = await request.post(`${BASE_URL}/api/auth/sign-in/username`, {
    headers: { 'sec-fetch-site': 'cross-site', origin: 'https://elsewhere.example' },
    data: { username: 'nobody', password: 'not-the-right-password' },
  })
  expect(response.status()).toBe(403)
})
