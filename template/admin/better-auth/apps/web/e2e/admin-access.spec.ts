import type { Page } from '@playwright/test'
import { expect, open, test } from './fixtures'
import { freshUsername, promoteByScript, signIn, signInAsAdmin, signUpByApi, t } from './auth-helpers'

// The admin's one lock is the account's role, read fresh at every admin call.

const PASSWORD = 'a-long-enough-password'

/** A new account, made an admin when asked, signed in on this page. */
async function signInNew(page: Page, name: string, { admin = false } = {}) {
  const username = freshUsername(name)
  await signUpByApi({ username, password: PASSWORD })
  if (admin) promoteByScript(username)
  await signIn(page, username, PASSWORD)
  await page.waitForURL(/\/account$/)
  return username
}

const userRow = (page: Page, username: string) => page.getByTestId('user-row').filter({ hasText: username })
const adminNav = (page: Page) => page.getByRole('navigation', { name: t('admin.title') })

test('signed out, /admin leads to sign-in', async ({ page }) => {
  await open(page, '/admin/users')
  await expect(page).toHaveURL(/\/sign-in\?/)
  await expect(page.getByTestId('user-row')).toHaveCount(0)
})

test('signed in without the role, the panel does not exist', async ({ page }) => {
  await signInNew(page, 'no.role')
  await open(page, '/admin/users')
  await expect(page.getByTestId('user-row')).toHaveCount(0)
  await expect(adminNav(page)).toHaveCount(0)
})

test('a role taken away during a session refuses the next change and page', async ({ page, browser }) => {
  const demoted = await signInNew(page, 'demoted', { admin: true })
  const target = freshUsername('untouched')
  await signUpByApi({ username: target, password: PASSWORD })
  await open(page, `/admin/users?q=${encodeURIComponent(target)}`)
  await expect(userRow(page, target)).toBeVisible()

  const other = await browser.newPage()
  await signInAsAdmin(other)
  await open(other, `/admin/users?q=${encodeURIComponent(demoted)}`)
  await userRow(other, demoted).getByLabel(t('admin.role')).selectOption('user')
  await expect(userRow(other, demoted).getByLabel(t('admin.role'))).toHaveValue('user')

  await userRow(page, target)
    .getByRole('button', { name: t('admin.ban') })
    .click()
  await expect(page.getByRole('alert')).toContainText(t('admin.changeNotMade'))
  await open(other, `/admin/users?q=${encodeURIComponent(target)}`)
  await expect(userRow(other, target)).not.toContainText(t('admin.banned'))
  await open(page, '/admin')
  await expect(adminNav(page)).toHaveCount(0)
  await other.close()
})

test('a suspended admin is out at once', async ({ page, browser }) => {
  const suspended = await signInNew(page, 'suspended', { admin: true })
  await open(page, '/admin')
  await expect(page.getByTestId('stat-users')).toBeVisible()

  const other = await browser.newPage()
  await signInAsAdmin(other)
  await open(other, `/admin/users?q=${encodeURIComponent(suspended)}`)
  await userRow(other, suspended)
    .getByRole('button', { name: t('admin.ban') })
    .click()
  await expect(userRow(other, suspended)).toContainText(t('admin.banned'))
  await other.close()

  await open(page, '/admin/users')
  await expect(page.getByTestId('user-row')).toHaveCount(0)
})

test("Better Auth's own admin addresses are closed, even to an admin", async ({ page }) => {
  await signInAsAdmin(page)
  for (const path of ['/api/auth/admin/list-users', '/api/auth/%61dmin/list-users', '/api/auth/Admin/list-users'])
    expect((await page.request.get(path)).status(), path).toBe(404)
  expect((await page.request.post('/api/auth/admin/set-role', { data: {} })).status()).toBe(404)
})

test('when the session ends on an open page, a refused change keeps the page and what was typed', async ({ page }) => {
  const username = freshUsername('kept')
  await signUpByApi({ username, password: PASSWORD })
  await signInAsAdmin(page)
  await open(page, `/admin/users?q=${encodeURIComponent(username)}`)
  const row = userRow(page, username)
  await expect(row).toBeVisible()
  await page.getByRole('searchbox').fill('half typed')
  await page.context().clearCookies()
  await row.getByRole('button', { name: t('admin.ban') }).click()
  await expect(page.getByRole('alert')).toContainText(t('admin.sessionEnded'))
  await expect(page.getByRole('searchbox')).toHaveValue('half typed')
})

test('when the session ends, a move inside the panel leads to sign-in', async ({ page }) => {
  await signInAsAdmin(page)
  await open(page, '/admin')
  await expect(page.getByTestId('stat-users')).toBeVisible()
  await page.context().clearCookies()
  await adminNav(page)
    .getByRole('link', { name: t('admin.users') })
    .click()
  await expect(page).toHaveURL(/\/sign-in\?/)
})

// admin:promote writes the role as a list ("user,admin"): the select must still say Admin.
test('a promoted account shows as Admin, and suspending it leaves the role', async ({ page }) => {
  const username = freshUsername('promoted')
  await signUpByApi({ username, password: PASSWORD })
  promoteByScript(username)
  await signInAsAdmin(page)
  await open(page, `/admin/users?q=${encodeURIComponent(username)}`)
  const row = userRow(page, username)
  await expect(row.getByLabel(t('admin.role'))).toHaveValue('admin')
  await row.getByRole('button', { name: t('admin.ban') }).click()
  await expect(row).toContainText(t('admin.banned'))
  await row.getByRole('button', { name: t('admin.unban') }).click()
  await expect(row).not.toContainText(t('admin.banned'))
  await page.reload()
  await expect(row.getByLabel(t('admin.role'))).toHaveValue('admin')
})
