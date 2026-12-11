import { expect, test } from 'bun:test'
import { hasSession, isPerPerson } from './private-pages'

test('account pages are per person, at any depth', () => {
  for (const path of [
    '/admin',
    '/admin/users',
    '/account',
    '/sign-in',
    '/sign-up/verify',
    '/forgot-password',
    '/reset-password',
    '/fr/account',
    '/es/sign-in',
    '/ht/admin/users',
    '/en/sign-up',
  ]) {
    expect(isPerPerson(path, null)).toBe(true)
  }
  for (const path of ['/', '/privacy', '/administrator', '/accounts-help', '/fr/privacy', '/fr', '/fr/administrator'])
    expect(isPerPerson(path, null)).toBe(false)
})

test('only a session cookie makes a page per person', () => {
  expect(hasSession('__session=abc; theme=dark')).toBe(true)
  expect(hasSession('__client_uat=0; theme=dark')).toBe(false)
  expect(hasSession('my__session=1')).toBe(false)
  expect(hasSession('better-auth.session_token=abc')).toBe(true)
  expect(hasSession('__Secure-better-auth.session_token=abc')).toBe(true)
  expect(hasSession(null)).toBe(false)
  expect(isPerPerson('/', '__session=abc')).toBe(true)
})
