import { expect, test } from 'bun:test'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { CHECKS, failureOutput, findCheck, NIGHTLY_CHECKS, OLD_CHECK_NAMES, PULL_REQUEST_CHECKS } from './checks'
import { stackFlags } from './stacks'

test('each name says the stack, plus -all for the all-add-ons project', () => {
  for (const [name, { setup, allAddOns }] of Object.entries(CHECKS)) {
    const expected = (setup.stack === 'TanStack-on-Cloudflare' ? 'cloudflare' : 'bun') + (allAddOns ? '-all' : '')
    expect(name, stackFlags(setup)).toBe(expected)
  }
})

test('the pull-request matrix in check.yml runs exactly the pull-request checks', () => {
  const workflow = Bun.YAML.parse(readFileSync(join(import.meta.dir, '../../.github/workflows/check.yml'), 'utf8')) as {
    jobs: { variant: { strategy: { matrix: { variant: string[] } } } }
  }
  expect([...workflow.jobs.variant.strategy.matrix.variant].sort()).toEqual([...PULL_REQUEST_CHECKS].sort())
})

test('pull requests run each stack; main and nightly add every add-on at once on each stack', () => {
  expect(PULL_REQUEST_CHECKS).toEqual(['cloudflare', 'bun'])
  expect(NIGHTLY_CHECKS).toEqual(['cloudflare-all', 'bun-all'])
  expect(CHECKS['bun-all']!.setup).toMatchObject({ auth: 'better-auth', mobile: true, worker: true })
  expect(CHECKS['cloudflare-all']!.setup).toMatchObject({ auth: 'better-auth', mobile: true, worker: false })
})

test('the old names still work, with a warning naming the new one', () => {
  for (const [old, current] of Object.entries(OLD_CHECK_NAMES)) {
    const found = findCheck(old)
    expect(found).toMatchObject({ name: current, warning: `"${old}" is now "${current}".` })
  }
  expect(findCheck('bun')).not.toHaveProperty('warning')
  expect(findCheck('heroku')).toMatchObject({ error: expect.stringContaining('Unknown check: heroku') })
})

test('the all-add-ons workflow runs exactly those checks, on every push to main and nightly', () => {
  const workflow = Bun.YAML.parse(readFileSync(join(import.meta.dir, '../../.github/workflows/nightly.yml'), 'utf8')) as {
    on: { push: { branches: string[] }; schedule: unknown[] }
    jobs: { nightly: { strategy: { matrix: { check: string[] } } } }
  }
  expect(workflow.on.push.branches).toEqual(['main'])
  expect(workflow.on.schedule).toHaveLength(1)
  expect(workflow.jobs.nightly.strategy.matrix.check).toEqual(NIGHTLY_CHECKS)
})

test('a failed step prints its last 400 lines in CI, 40 locally, stdout then stderr', () => {
  const lines = Array.from({ length: 500 }, (_, i) => `line ${i}`)
  const result = { stdout: lines.slice(0, 450).join('\n') + '\n', stderr: lines.slice(450).join('\n') }
  expect(failureOutput(result, true).split('\n')).toEqual(lines.slice(100))
  expect(failureOutput(result, false).split('\n')).toEqual(lines.slice(460))
})

test("the Playwright setup action is the same file in the starter's CI and in every project's", () => {
  const root = join(import.meta.dir, '../..')
  const ours = readFileSync(join(root, '.github/actions/playwright/action.yml'), 'utf8')
  expect(readFileSync(join(root, 'template/base/.github/actions/playwright/action.yml'), 'utf8')).toBe(ours)
})
