import { expect, open, test } from './fixtures'
import { ensureAdmin, freshUsername, promoteByScript, signIn, signInAsAdmin, signUpByApi, t } from './auth-helpers'
import { accessToken, passAccess } from './cf-access'
import { E2E_ADMIN } from './env'

const PAGES = ['/admin', '/admin/users', '/ADMIN', '/fr/admin', '/Es/Admin/users', '/%61dmin/users']

test('without a good Access token, /admin does not exist', async ({ request }) => {
  const tokens = [undefined, await accessToken({ aud: 'another-application' }), await accessToken({ expiresIn: '-1h' })]
  for (const token of tokens) {
    for (const path of PAGES) {
      const headers = token ? { 'cf-access-jwt-assertion': token } : undefined
      expect((await request.get(path, { headers, maxRedirects: 0 })).status(), path).toBe(404)
    }
  }
})

test('a good token alone is not enough: the account needs the role', async ({ page }) => {
  const username = freshUsername('no.role')
  await signUpByApi({ username, password: 'a-long-enough-password' })
  await signIn(page, username, 'a-long-enough-password')
  await page.waitForURL(/\/account$/)
  await passAccess(page.context())
  await open(page, '/admin/users')
  await expect(page.getByTestId('user-row')).toHaveCount(0)
  await expect(page.getByRole('navigation', { name: t('admin.title') })).toHaveCount(0)
})

test('the role alone is not enough, and both open the panel', async ({ page }) => {
  await ensureAdmin()
  await signIn(page, E2E_ADMIN.username, E2E_ADMIN.password)
  await page.waitForURL(/\/account$/)
  expect((await page.goto('/admin/users'))?.status()).toBe(404)
  await passAccess(page.context())
  await open(page, '/admin/users')
  await expect(page.getByTestId('user-row').first()).toBeVisible()
})

test('when Access ends on an open page, a refused change keeps the page and what was typed', async ({ page }) => {
  const username = freshUsername('kept')
  await signUpByApi({ username, password: 'a-long-enough-password' })
  await signInAsAdmin(page)
  await open(page, `/admin/users?q=${encodeURIComponent(username)}`)
  const row = page.getByTestId('user-row').filter({ hasText: username })
  await expect(row).toBeVisible()
  await page.getByRole('searchbox').fill('half typed')
  await page.context().clearCookies({ name: 'CF_Authorization' })
  await row.getByRole('button', { name: t('admin.ban') }).click()
  await expect(page.getByRole('alert')).toContainText(t('admin.accessEnded'))
  await expect(page.getByRole('searchbox')).toHaveValue('half typed')
})

test('when Access ends, a page load reloads once by itself', async ({ page }) => {
  await signInAsAdmin(page)
  await open(page, '/admin')
  await expect(page.getByTestId('stat-users')).toBeVisible()
  await page.context().clearCookies({ name: 'CF_Authorization' })
  // Nothing stands in front of the test server, so the reload is the 404.
  const reload = page.waitForResponse((response) => response.request().isNavigationRequest())
  await page
    .getByRole('navigation', { name: t('admin.title') })
    .getByRole('link', { name: t('admin.users') })
    .click()
  expect((await reload).status()).toBe(404)
})

test('and if a reload was just tried, it says so instead, with a way back', async ({ page }) => {
  await signInAsAdmin(page)
  await open(page, '/admin')
  await expect(page.getByTestId('stat-users')).toBeVisible()
  // As if this tab had just reloaded by itself: it must not do it again.
  await page.evaluate(() => sessionStorage.setItem('admin-refused-reload', String(Date.now())))
  await page.context().clearCookies({ name: 'CF_Authorization' })
  await page
    .getByRole('navigation', { name: t('admin.title') })
    .getByRole('link', { name: t('admin.users') })
    .click()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(t('admin.accessEnded'))
  await expect(page.getByRole('link', { name: t('admin.signInAgain') })).toBeVisible()
})

// admin:promote writes the role as a list ("user,admin"): the select must still say Admin.
test('a promoted account shows as Admin, and suspending it leaves the role', async ({ page }) => {
  const username = freshUsername('promoted')
  await signUpByApi({ username, password: 'a-long-enough-password' })
  promoteByScript(username)
  await signInAsAdmin(page)
  await open(page, `/admin/users?q=${encodeURIComponent(username)}`)
  const row = page.getByTestId('user-row').filter({ hasText: username })
  await expect(row.getByLabel(t('admin.role'))).toHaveValue('admin')
  await row.getByRole('button', { name: t('admin.ban') }).click()
  await expect(row).toContainText(t('admin.banned'))
  await row.getByRole('button', { name: t('admin.unban') }).click()
  await expect(row).not.toContainText(t('admin.banned'))
  await page.reload()
  await expect(row.getByLabel(t('admin.role'))).toHaveValue('admin')
})
