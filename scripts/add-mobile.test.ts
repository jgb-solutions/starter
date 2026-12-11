import { expect, test } from 'bun:test'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { ignorePinnedSentry, pinWebSentry, WEB_SENTRY_PINS } from './add-mobile'

const template = (path: string) => JSON.parse(readFileSync(join(import.meta.dir, '../template/base', path), 'utf8'))

test("adding the app pins the website's Sentry packages at its own SDK's version", () => {
  const web = template('apps/web/package.json')
  const sdk: string = web.dependencies['@sentry/tanstackstart-react']
  const pinned = pinWebSentry(web.dependencies)
  for (const name of WEB_SENTRY_PINS) expect(pinned[name]).toBe(sdk)
  // Everything else is kept, and the list stays sorted as package.json files are.
  for (const [name, version] of Object.entries<string>(web.dependencies)) expect(pinned[name]).toBe(version)
  expect(Object.keys(pinned)).toEqual(Object.keys(pinned).toSorted((a, b) => a.localeCompare(b)))
})

test('a website without the Sentry SDK gets no pins', () => {
  expect(pinWebSentry({ react: '19.2.0' })).toEqual({ react: '19.2.0' })
})

test('knip counts the pinned packages as used in apps/web, once', () => {
  const knip = ignorePinnedSentry(template('knip.json'))
  expect(knip.workspaces?.['apps/web']?.ignoreDependencies).toEqual(WEB_SENTRY_PINS)
  expect(ignorePinnedSentry(knip)).toEqual(knip)
})
