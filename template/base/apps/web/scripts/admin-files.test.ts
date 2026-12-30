import { expect, test } from 'bun:test'
import { adminLeaks, type BrowserFiles } from './admin-files'

const route = '/app/src/routes/{-$locale}/_accounts/admin/users.tsx'
const clean: BrowserFiles = {
  'shell.js': { '/app/src/components/Layout.tsx': [], [route]: [`${route}?tsr-split=component`] },
  'users.js': { [`${route}?tsr-split=component`]: [] },
}
const alone = (names: Iterable<string>) => new Set(names)

test("visitors' files hold nothing of /admin's", () => {
  expect(adminLeaks(clean, ['shell.js'], alone)).toEqual([])
})

test('a planted admin module is found, at first load or later', () => {
  const planted = '/app/src/components/admin/Secret.tsx'
  expect(adminLeaks({ ...clean, 'shell.js': { ...clean['shell.js'], [planted]: [] } }, ['shell.js'], alone)).toHaveLength(1)
  const later: BrowserFiles = {
    ...clean,
    'shell.js': { '/app/src/components/Layout.tsx': [planted] },
    'secret.js': { [planted]: [] },
  }
  expect(adminLeaks(later, ['shell.js'], alone)).toHaveLength(1)
})

test('a file the list does not name is a problem, not a pass', () => {
  expect(adminLeaks(clean, ['assets/shell.js'], alone)).toHaveLength(1)
})
