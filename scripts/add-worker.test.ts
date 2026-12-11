import { expect, test } from 'bun:test'
import { CI_JOB, withWorkerRule } from './add-worker'

test('rewrites the template\'s "add the Worker" rule', () => {
  const rules =
    "- **Jobs:** croner.\n- **Third-party data never goes out from the server's IP.** Before the app calls…\n- **Deploys:** CI.\n"
  const updated = withWorkerRule(rules)
  expect(updated).toContain("- **Third-party data and Cloudflare's services go through the Worker**")
  expect(updated).not.toContain('Before the app calls')
  expect(updated.split('\n')).toHaveLength(rules.split('\n').length)
})

test('adds the rule after the settings line when there is none', () => {
  const updated = withWorkerRule('- **Settings:** env.\n- **Deploys:** CI.\n')
  expect(updated).toBe(`- **Settings:** env.\n${withWorkerRule('- **Third-party data:** x').trim()}\n- **Deploys:** CI.\n`)
})

test('the CI job is valid YAML, deploys on main only after the checks and browser tests, and never prints the token', () => {
  const job = (Bun.YAML.parse(`jobs:${CI_JOB}`) as { jobs: { worker: Record<string, unknown> } }).jobs.worker
  expect(job.needs).toEqual(['check', 'e2e'])
  expect(String(job.if)).toContain("github.ref == 'refs/heads/main'")
  expect(CI_JOB).toContain('-- apps/worker packages/core/src/worker')
  expect(CI_JOB).not.toMatch(/echo[^\n]*CLOUDFLARE_API_TOKEN\b[^\n]*\$\{?CLOUDFLARE_API_TOKEN/)
})
