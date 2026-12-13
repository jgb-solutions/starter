import { defineConfig, devices } from '@playwright/test'
import { BASE_URL, E2E_PORT } from './e2e/env'

/**
 * End-to-end tests: a real browser against the production server, compiled as the image runs it
 * (`bun run build && bun run compile`, then `dist/server`; scripts/compile.ts),
 * on a fresh SQLite file in .e2e/ (your dev data in data/ isn't touched) and with the jobs off.
 *   bun run test:e2e          # headless
 *   bun run test:e2e --ui     # interactive
 */
export default defineConfig({
  testDir: './e2e',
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
    command: 'rm -rf .e2e && mkdir -p .e2e && bun run build && bun run compile && bun scripts/cardy-files.ts .e2e/cardy && ./dist/server',
    url: `${BASE_URL}/robots.txt`,
    env: {
      E2E: '1',
      CI: '1',
      NODE_ENV: 'production',
      DATABASE_PATH: '.e2e/test.sqlite',
      MIGRATIONS_DIR: 'drizzle',
      JOBS: 'off',
      REDIS_URL: 'redis://127.0.0.1:1',
      PORT: String(E2E_PORT),
      HOST: '127.0.0.1',
      // Share cards' files (scripts/cardy-files.ts), beside the executable as in the image.
      CARDY_DIR: '.e2e/cardy',
    },
    reuseExistingServer: false,
    timeout: 180_000,
  },
})
