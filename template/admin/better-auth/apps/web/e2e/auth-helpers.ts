import { spawnSync } from 'node:child_process'
import type { Page } from '@playwright/test'
import { createTranslator } from '@jgb-solutions/kit/i18n'
import { accountsEn } from '@__APP_SLUG__/core/messages/accounts/en'
import { passAccess } from './cf-access'
import { open } from './fixtures'
import { BASE_URL, E2E_ADMIN } from './env'

/** The accounts pages' English words (the unprefixed pages), for the specs to look for. */
export const t = createTranslator('en', accountsEn)

let adminReady: Promise<void> | undefined

/** An existing account made an admin the way the maintainer does it (scripts/admin-promote.ts). */
export function promoteByScript(username: string): void {
  const promote = spawnSync('bun', ['scripts/admin-promote.ts', username, ...E2E_ADMIN.promote], { encoding: 'utf8' })
  if (promote.status !== 0) throw new Error(`admin:promote failed: ${promote.stderr}${promote.stdout}`)
}

/**
 * Makes sure the E2E admin exists: signs it up through Better Auth's API, then makes it admin with
 * admin:promote, the script the maintainer runs for the first admin (scripts/admin-promote.ts), against the
 * E2E run's own database. Safe to call from every test: a second sign-up is refused, and promoting an
 * admin again changes nothing.
 */
export function ensureAdmin(): Promise<void> {
  adminReady ??= (async () => {
    await signUpByApi({ username: E2E_ADMIN.username, email: E2E_ADMIN.email, password: E2E_ADMIN.password })
    promoteByScript(E2E_ADMIN.username)
  })()
  return adminReady
}

/** Creates an account through Better Auth's API, without touching the browser's session. No email: a placeholder, as the sign-up page does. */
export async function signUpByApi(account: { username: string; password: string; email?: string }) {
  return fetch(`${BASE_URL}/api/auth/sign-up/email`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', origin: BASE_URL },
    body: JSON.stringify({
      name: account.username,
      username: account.username,
      email: account.email ?? `${account.username.replaceAll('.', '-')}-${Date.now()}@users.invalid`,
      password: account.password,
    }),
  })
}

/** A username nobody has yet in this run. */
export const freshUsername = (base: string) => `${base}${Date.now().toString(36)}${Math.floor(Math.random() * 1000)}`

/** Signs in on the page with a username or an email address. */
export async function signIn(page: Page, login: string, password: string) {
  await open(page, '/sign-in')
  await page.getByLabel(t('fields.login')).fill(login)
  await page.getByLabel(t('fields.password'), { exact: true }).fill(password)
  await page.getByRole('button', { name: t('signIn.submit'), exact: true }).click()
}

/** Signed in as the E2E admin, through both locks. */
export async function signInAsAdmin(page: Page) {
  await ensureAdmin()
  await passAccess(page.context())
  await signIn(page, E2E_ADMIN.username, E2E_ADMIN.password)
  await page.waitForURL(/\/account$/)
}
