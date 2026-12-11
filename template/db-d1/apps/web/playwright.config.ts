import { defineConfig, devices } from '@playwright/test'
import { BASE_URL, E2E_PORT } from './e2e/env'

/**
 * End-to-end tests: a real browser against a production build running in workerd (`vite preview`),
 * on a fresh local D1 database in .cloudflare/e2e (your dev data in .cloudflare/state isn't touched).
 *   bun run test:e2e          # headless
 *   bun run test:e2e --ui     # interactive
 *
 * Vite runs on Node here (its shebang; docs/CLOUDFLARE.md, "Why cf runs on Node"); Playwright stays on Bun.
 */
/**
 * `bun --bun playwright test` puts a `node` that is really Bun at the front of PATH (a bun-node-* folder) for
 * everything it starts. cf and Vite need the real Node (docs/CLOUDFLARE.md, "Why cf runs on Node"), so the
 * web server gets PATH without that folder.
 */
const PATH = (process.env.PATH ?? '')
  .split(':')
  .filter((dir) => !/[/\\]bun-node-/.test(dir))
  .join(':')

export default defineConfig({
  testDir: './e2e',
  // Deletes the test build afterwards, so it can never be deployed by mistake (e2e/teardown.ts).
  globalTeardown: './e2e/teardown.ts',
  fullyParallel: true,
  // One worker per core in CI (Playwright's default is half): the runner does nothing else meanwhile, and
  // the browser tests are the longest step (fast pipelines, 2026-12-08).
  workers: process.env.CI ? '100%' : undefined,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['github'], ['html', { open: 'never' }]] : [['list']],
  use: { baseURL: BASE_URL, trace: 'retain-on-failure', screenshot: 'only-on-failure' },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'] }, grepInvert: /@mobile/ },
    { name: 'mobile', use: { ...devices['Pixel 7'] }, grep: /@mobile/ },
    // Safari's engine, for the tests tagged @webkit (cards with a button inside, which WebKit lays out
    // differently). They run in Chromium too.
    { name: 'webkit', use: { ...devices['Desktop Safari'] }, grep: /@webkit/ },
  ],
  webServer: {
    command: `rm -rf .cloudflare/e2e && bun scripts/d1-migrate.ts --local --persist-to .cloudflare/e2e && vite build && vite preview --port ${E2E_PORT} --strictPort --host 127.0.0.1`,
    url: `${BASE_URL}/robots.txt`,
    env: { E2E: '1', CI: '1', PATH },
    reuseExistingServer: false,
    stdout: 'ignore',
    timeout: 180_000,
  },
})
