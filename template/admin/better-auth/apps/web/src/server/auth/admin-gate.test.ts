import { expect, test } from 'bun:test'
import { ADMIN_REFUSED } from '../../lib/admin-refusal'
import { checkAdmin } from './admin-gate'

const base = { id: 'u1', name: 'Ana', username: 'ana', email: 'ana@example.com', image: null }
const admin = { ...base, role: 'admin' }
const refusal = (result: ReturnType<typeof checkAdmin>) => (result.ok ? null : result.refusal)

test('the admin role opens it, also in a list of roles', () => {
  expect(checkAdmin(admin)).toMatchObject({ ok: true, user: { id: 'u1' } })
  expect(checkAdmin({ ...base, role: 'user,admin' }).ok).toBe(true)
})

test('signed in without the role is refused', () => {
  expect(refusal(checkAdmin({ ...base, role: 'user' }))).toBe(ADMIN_REFUSED.role)
})

test('signed out, or suspended whatever the session says', () => {
  expect(refusal(checkAdmin(null))).toBe(ADMIN_REFUSED.session)
  expect(refusal(checkAdmin({ ...admin, banned: true }))).toBe(ADMIN_REFUSED.session)
})
