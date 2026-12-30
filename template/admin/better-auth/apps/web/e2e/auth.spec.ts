import { accountsFr } from '@__APP_SLUG__/core/messages/accounts/fr'
import { expect, open, test } from './fixtures'
import { ensureAdmin, freshUsername, signIn, signInAsAdmin, signUpByApi, t } from './auth-helpers'
import { passAccess } from './cf-access'
import { BASE_URL, E2E_ADMIN, E2E_PORT } from './env'

test('the admin signs in, sees the panel and the users list', async ({ page }) => {
  await signInAsAdmin(page)
  await page.getByRole('link', { name: t('account.admin') }).click()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(t('admin.overview'))
  await expect(page.getByTestId('stat-admins')).toHaveText(/[1-9]/)

  await page
    .getByRole('navigation', { name: t('admin.title') })
    .getByRole('link', { name: t('admin.users') })
    .click()
  await expect(page.getByTestId('user-row').filter({ hasText: E2E_ADMIN.username })).toBeVisible()
})

test('wrong passwords are refused without saying which part was wrong', async ({ page }) => {
  await ensureAdmin()
  await signIn(page, E2E_ADMIN.username, 'not-the-right-password')
  await expect(page.getByRole('alert')).toHaveText(t('errors.INVALID_USERNAME_OR_PASSWORD'))
  await signIn(page, E2E_ADMIN.email, 'not-the-right-password')
  await expect(page.getByRole('alert')).toHaveText(t('errors.INVALID_EMAIL_OR_PASSWORD'))
})

test('the admin signs in with their email address too', async ({ page }) => {
  await ensureAdmin()
  await signIn(page, E2E_ADMIN.email, E2E_ADMIN.password)
  await page.waitForURL(/\/account$/)
  await expect(page.getByTestId('account-name')).toHaveText(E2E_ADMIN.username)
})

// No email is ever sent, so there is nothing to confirm: a new account signs in straight away.
test('a new account signs up with a username alone and lands on its account page', async ({ page }) => {
  const username = freshUsername('new.person')
  await open(page, '/sign-up')
  await page.getByLabel(t('fields.username')).fill(username)
  await page.getByLabel(t('fields.password'), { exact: true }).fill('a-long-enough-password')
  await page.getByRole('button', { name: t('signUp.submit') }).click()
  await page.waitForURL(/\/account$/)
  await expect(page.getByTestId('account-name')).toHaveText(username)
  // No address was given: the placeholder is never shown.
  await expect(page.getByText('users.invalid')).toHaveCount(0)
})

test('a taken username is refused with its own message', async ({ page }) => {
  await ensureAdmin()
  await open(page, '/sign-up')
  await page.getByLabel(t('fields.username')).fill(E2E_ADMIN.username)
  await page.getByLabel(t('fields.password'), { exact: true }).fill('a-long-enough-password')
  await page.getByRole('button', { name: t('signUp.submit') }).click()
  await expect(page.getByRole('alert')).toHaveText(t('errors.USERNAME_IS_ALREADY_TAKEN'))
})

test('the admin can change a role and suspend an account', async ({ page }) => {
  const username = freshUsername('member')
  // Made through the API, so this browser stays signed out until the admin signs in.
  expect((await signUpByApi({ username, password: 'a-long-enough-password' })).status).toBe(200)

  await signInAsAdmin(page)
  await open(page, `/admin/users?q=${encodeURIComponent(username)}`)
  const row = page.getByTestId('user-row').filter({ hasText: username })
  await row.getByLabel(t('admin.role')).selectOption('admin')
  await expect(row.getByLabel(t('admin.role'))).toHaveValue('admin')
  await row.getByRole('button', { name: t('admin.ban') }).click()
  await expect(row).toContainText(t('admin.banned'))
  await row.getByRole('button', { name: t('admin.unban') }).click()
  await expect(row).not.toContainText(t('admin.banned'))
})

test('signed-out visitors are sent to sign in, and the panel stays hidden from others', async ({ page, request }) => {
  await passAccess(page.context())
  await open(page, '/admin/users')
  await expect(page).toHaveURL(/\/sign-in\?redirect=%2Fadmin%2Fusers&reason=admin/)
  // Admin server functions refuse callers without the role.
  const res = await request.get('/account')
  expect(res.url()).toContain('/sign-in')
})

test('a visitor sent to sign in is told why, and is told when it worked', async ({ page }) => {
  await ensureAdmin()
  await passAccess(page.context())
  await open(page, '/admin/users')
  await expect(page.getByTestId('sign-in-notice')).toHaveText(t('reasons.admin'))
  // The reason and the way back carry over to sign-up and back.
  await page.getByRole('link', { name: t('signIn.createOne') }).click()
  await expect(page.getByTestId('sign-in-notice')).toHaveText(t('reasons.admin'))
  await page.getByRole('link', { name: t('signUp.signIn') }).click()
  await expect(page).toHaveURL(/redirect=%2Fadmin%2Fusers&reason=admin/)
  // The client-side swap from sign-up is done before typing.
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(t('signIn.title'))

  await page.getByLabel(t('fields.login')).fill(E2E_ADMIN.username)
  await page.getByLabel(t('fields.password'), { exact: true }).fill(E2E_ADMIN.password)
  await page.getByRole('button', { name: t('signIn.submit'), exact: true }).click()
  await expect(page.getByTestId('done-toast')).toContainText(t('done.signed-in'))
  // Back where they were going; the fragment is gone, so a reload doesn't say it again.
  await expect(page).toHaveURL(/\/admin\/users$/)
  await page.reload()
  await expect(page.getByTestId('done-toast')).toHaveCount(0)
  // A crafted #done= shows nothing.
  await open(page, '/account#done=hacked')
  await expect(page.getByTestId('done-toast')).toHaveCount(0)
})

test('only listed reasons are shown: a link cannot put its own words on the page', async ({ page }) => {
  await open(page, '/sign-in?reason=Your%20account%20is%20locked')
  await expect(page.getByTestId('sign-in-notice')).toHaveCount(0)
})

test('a passkey added on the account page signs in without the password', async ({ page, browserName }) => {
  // Chromium's virtual authenticator stands in for a phone or a laptop's fingerprint reader. Passkeys
  // need a domain, never an IP address, so this test runs on localhost (the same server).
  test.skip(browserName !== 'chromium', 'the virtual authenticator is Chromium only')
  const site = `http://localhost:${E2E_PORT}`
  const username = freshUsername('pat.passkey')
  await signUpByApi({ username, password: 'passkey-test-password-1234' })
  const cdp = await page.context().newCDPSession(page)
  await cdp.send('WebAuthn.enable')
  await cdp.send('WebAuthn.addVirtualAuthenticator', {
    options: {
      protocol: 'ctap2',
      transport: 'internal',
      hasResidentKey: true,
      hasUserVerification: true,
      isUserVerified: true,
      automaticPresenceSimulation: true,
    },
  })

  await open(page, `${site}/sign-in`)
  await page.getByLabel(t('fields.login')).fill(username)
  await page.getByLabel(t('fields.password'), { exact: true }).fill('passkey-test-password-1234')
  await page.getByRole('button', { name: t('signIn.submit'), exact: true }).click()
  await page.waitForURL(/\/account$/)
  await expect(page.getByText(t('account.noPasskeys'))).toBeVisible()
  await page.getByRole('button', { name: t('account.addPasskey') }).click()
  await expect(page.getByText(t('account.passkeyAdded'))).toBeVisible()
  await expect(page.getByTestId('passkeys').getByRole('listitem')).toHaveCount(1)

  await page.getByRole('button', { name: t('account.signOut') }).click()
  await page.waitForURL(`${site}/`)
  await open(page, `${site}/sign-in`)
  await page.getByRole('button', { name: t('signIn.passkey') }).click()
  await page.waitForURL(/\/account$/)
  await expect(page.getByTestId('account-name')).toHaveText(username)

  // Just signed in, so it can be removed (after five minutes the page asks to sign in again)
  await page.getByRole('button', { name: t('account.removePasskey'), exact: true }).click()
  await expect(page.getByText(t('account.noPasskeys'))).toBeVisible()
})

test('a forgotten password: the admin sets a new one, and only that one works', async ({ page, browser }) => {
  const username = freshUsername('fran.forgot')
  await signUpByApi({ username, password: 'the-forgotten-password-1234' })
  await signInAsAdmin(page)
  await open(page, `/admin/users?q=${encodeURIComponent(username)}`)
  await page
    .getByTestId('user-row')
    .filter({ hasText: username })
    .getByRole('button', { name: t('admin.setPassword') })
    .click()
  const notice = await page.getByTestId('password-notice').textContent()
  const password = /: (\S+)\. Give it/.exec(notice ?? '')?.[1]
  expect(password).toBeTruthy()

  // The person, in a browser of their own.
  const context = await browser.newContext({ baseURL: BASE_URL })
  const other = await context.newPage()
  await signIn(other, username, 'the-forgotten-password-1234')
  await expect(other.getByRole('alert')).toHaveText(t('errors.INVALID_USERNAME_OR_PASSWORD'))
  await signIn(other, username, password!)
  await other.waitForURL(/\/account$/)
  await context.close()
})

// The E2E server has no Google keys: "Continue with Google" and "Connect Google" stay hidden, and so
// do Google's refusals (a site without Google can't get them; googleErrorText is unit-tested).
test('Google: hidden without its keys, refusals included', async ({ page }) => {
  await open(page, '/sign-in')
  await expect(page.getByRole('button', { name: t('signIn.google') })).toHaveCount(0)
  await open(page, '/sign-in?error=account_not_linked')
  await expect(page.getByRole('alert')).toHaveCount(0)
  await open(page, '/sign-in?error=Your%20account%20is%20locked')
  await expect(page.getByRole('alert')).toHaveCount(0)

  await signInAsAdmin(page)
  await expect(page.getByRole('button', { name: t('account.connectGoogle') })).toHaveCount(0)
})

// The root route renders the page frame once; account and admin pages never render it again.
test('account and admin pages have one header and one footer', async ({ page }) => {
  for (const path of ['/sign-in', '/sign-up']) {
    await open(page, path)
    await expect(page.locator('header')).toHaveCount(1)
    await expect(page.locator('footer')).toHaveCount(1)
  }
  await signInAsAdmin(page)
  await expect(page.locator('header')).toHaveCount(1)
  await open(page, '/admin')
  await expect(page.locator('header')).toHaveCount(1)
  await expect(page.locator('footer')).toHaveCount(1)
})

// The accounts pages are in every language, like the rest of the site: English at the plain address,
// the others under their prefix, and /en goes back to the plain address.
test('sign-in is in French under /fr, and /en goes to the plain address', async ({ page }) => {
  await open(page, '/fr/sign-in')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(accountsFr.signIn.title)
  await expect(page.getByRole('link', { name: accountsFr.signIn.createOne })).toHaveAttribute('href', /^\/fr\/sign-up/)
  await page.goto('/en/sign-in')
  await expect(page).toHaveURL((url) => url.pathname === '/sign-in')
})
