import { expect, test } from 'bun:test'
import { ADMIN_REFUSED } from '../../lib/admin-refusal'
import { checkAdmin } from './admin-gate'

const base = { id: 'u1', name: 'Ana', username: 'ana', email: 'ana@example.com', image: null }
const admin = { ...base, role: 'admin' }
const refusal = (result: ReturnType<typeof checkAdmin>) => (result.ok ? null : result.refusal)

test('both locks: an Access token and the role', () => {
  expect(checkAdmin(true, admin)).toMatchObject({ ok: true, user: { id: 'u1' } })
  expect(checkAdmin(true, { ...base, role: 'user,admin' }).ok).toBe(true)
})

test('either one missing refuses', () => {
  expect(refusal(checkAdmin(false, admin))).toBe(ADMIN_REFUSED.access)
  expect(refusal(checkAdmin(true, { ...base, role: 'user' }))).toBe(ADMIN_REFUSED.role)
  expect(refusal(checkAdmin(false, null))).toBe(ADMIN_REFUSED.access)
})

test('signed out, or suspended whatever the session says', () => {
  expect(refusal(checkAdmin(true, null))).toBe(ADMIN_REFUSED.session)
  expect(refusal(checkAdmin(true, { ...admin, banned: true }))).toBe(ADMIN_REFUSED.session)
})
