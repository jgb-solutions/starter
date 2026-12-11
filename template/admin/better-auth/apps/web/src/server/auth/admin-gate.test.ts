import { expect, test } from 'bun:test'
import { adminFromSession } from './admin-gate'

const base = { id: 'u1', name: 'Ana', username: 'ana', email: 'ana@example.com', image: null }

test('an admin gets in', () => {
  expect(adminFromSession({ ...base, role: 'admin' })?.id).toBe('u1')
  expect(adminFromSession({ ...base, role: 'user,admin' })?.role).toBe('admin')
})

test('a suspended admin is signed out, whatever the session says', () => {
  expect(adminFromSession({ ...base, role: 'admin', banned: true })).toBeNull()
})

test('everyone else stays out', () => {
  expect(adminFromSession({ ...base, role: 'user' })).toBeNull()
  expect(adminFromSession(null)).toBeNull()
  expect(adminFromSession(undefined)).toBeNull()
})
