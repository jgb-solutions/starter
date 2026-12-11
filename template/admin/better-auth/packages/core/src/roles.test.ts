import { describe, expect, it } from 'bun:test'
import { createTranslator } from '@jgb-solutions/kit/i18n'
import { googleErrorText, isSafeRedirectPath, safeRedirect, signUpProblem } from './auth-text'
import { accountsEn } from './messages/accounts/en'
import { canOpenAdmin, isRole, roleOf } from './roles'

const t = createTranslator('en', accountsEn)

describe('roles', () => {
  it('lets only admin-panel roles into the panel, including in role lists', () => {
    expect(canOpenAdmin('admin')).toBe(true)
    expect(canOpenAdmin('user,admin')).toBe(true)
    expect(canOpenAdmin('user')).toBe(false)
    expect(canOpenAdmin(null)).toBe(false)
    expect(isRole('admin')).toBe(true)
    expect(isRole('root')).toBe(false)
  })
})

describe('safeRedirect', () => {
  it('keeps paths on this site and drops everything else', () => {
    expect(safeRedirect('/admin/users?q=a')).toBe('/admin/users?q=a')
    expect(safeRedirect('//evil.example')).toBeUndefined()
    expect(safeRedirect('/\\evil.example')).toBeUndefined()
    expect(safeRedirect('https://evil.example')).toBeUndefined()
    expect(safeRedirect(42)).toBeUndefined()
  })

  it('reads the app role from Better Auth role lists, admin first', () => {
    expect(roleOf('user,admin')).toBe('admin')
    expect(roleOf('user')).toBe('user')
    expect(roleOf('root')).toBe('user')
    expect(roleOf(null)).toBe('user')
  })
})

describe('open redirects', () => {
  it('refuses every way of reaching another site', () => {
    for (const path of [
      '/\t/evil.example',
      '/\n/evil.example',
      '/\r/evil.example',
      '/\\evil.example',
      '/\\/evil.example',
      '/%09/evil.example',
      '/%0a/evil.example',
      '/%0D/evil.example',
      '/%5c/evil.example',
      '/%2f/evil.example',
      '/a\u007fb',
      '//evil.example',
      'https://evil.example',
      'evil.example',
      '/%E0%A4%A',
      // No "//" before the query, wherever it is: a language prefix stripped off leaves "//evil.example".
      '/fr//evil.example',
      '/es//evil.example/x?y=1',
      '/account//settings',
      '/fr/%2f/evil.example',
      '/a%3F//evil.example',
    ])
      expect(isSafeRedirectPath(path), JSON.stringify(path)).toBe(false)
  })

  it('keeps ordinary paths on this site', () => {
    for (const path of [
      '/',
      '/account',
      '/admin/users?q=a%20b',
      '/fr/compte#top',
      '/search?q=%C3%A9t%C3%A9',
      '/account?next=https://example.com',
      '/fr/compte#a//b',
    ])
      expect(isSafeRedirectPath(path), path).toBe(true)
  })
})

describe('googleErrorText', () => {
  it("words Google's known refusals and nothing else", () => {
    expect(googleErrorText(t, 'account_not_linked')).toBe(accountsEn.errors.ACCOUNT_NOT_LINKED)
    expect(googleErrorText(t, 'account_already_linked_to_different_user')).toBe(accountsEn.errors.GOOGLE_ALREADY_LINKED)
    expect(googleErrorText(t, 'Your account is locked')).toBeUndefined()
    expect(googleErrorText(t, undefined)).toBeUndefined()
  })
})

describe('signUpProblem', () => {
  const ok = { username: 'Jean.B', email: '', password: 'a'.repeat(12) }
  it('accepts what the server accepts', () => {
    expect(signUpProblem(ok)).toBeUndefined()
    expect(signUpProblem({ ...ok, email: ' me@example.com ' })).toBeUndefined()
  })
  it('names the first problem with an error code the catalogs word', () => {
    expect(signUpProblem({ ...ok, username: 'ab' })).toBe('USERNAME_TOO_SHORT')
    expect(signUpProblem({ ...ok, username: 'a'.repeat(31) })).toBe('USERNAME_TOO_LONG')
    expect(signUpProblem({ ...ok, username: 'jean b' })).toBe('INVALID_USERNAME')
    expect(signUpProblem({ ...ok, email: 'me@' })).toBe('INVALID_EMAIL')
    expect(signUpProblem({ ...ok, password: 'short' })).toBe('PASSWORD_TOO_SHORT')
  })
})
