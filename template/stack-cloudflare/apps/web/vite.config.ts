import { defineConfig } from 'vite'
import { cloudflare } from '@cloudflare/vite-plugin'
import { tanstackStart } from '@tanstack/react-start/plugin/vite'
import tailwindcss from '@tailwindcss/vite'
import viteReact from '@vitejs/plugin-react'
import { fileURLToPath, URL } from 'node:url'
import { writeFileSync } from 'node:fs'

export default defineConfig({
  plugins: [
    // Runs the app in workerd (the Workers runtime) in dev and preview, with local bindings
    // (D1, R2, Queues…) from cloudflare.config.ts, which also gives E2E builds their own Worker name and
    // no routes or crons. E2E runs keep their data apart.
    cloudflare({
      viteEnvironment: { name: 'ssr' },
      persistState: process.env.E2E ? { path: '.cloudflare/e2e' } : true,
    }),
    tailwindcss(),
    tanstackStart(),
    // Whether this is a build made for tests (the dev server and the E2E build), written into the code, so
    // no setting of a deployed app can say so. Only such a build may trust test keys.
    {
      name: 'test-build',
      config: (_, { command }) => ({
        define: { 'import.meta.env.TEST_BUILD': JSON.stringify(command === 'serve' || process.env.E2E === '1') },
      }),
    },
    // The commit this build was made from, for /api/health: Workers Builds sets WORKERS_CI_COMMIT_SHA.
    // Empty on a machine (`bun run deploy` by hand), where the deploy check can't match.
    {
      name: 'build-commit',
      config: () => ({ define: { 'import.meta.env.BUILD_COMMIT': JSON.stringify(process.env.WORKERS_CI_COMMIT_SHA ?? '') } }),
    },
    // For scripts/check-bundle-size.ts: which of our modules went into each of the browser's files.
    {
      name: 'browser-files',
      applyToEnvironment: ({ name }) => name === 'client' && Boolean(process.env.BROWSER_FILES),
      writeBundle(_, bundle) {
        const files = Object.values(bundle).flatMap((file) =>
          file.type === 'chunk'
            ? [[file.fileName, Object.fromEntries(file.moduleIds.map((id) => [id, this.getModuleInfo(id)?.dynamicallyImportedIds ?? []]))]]
            : [],
        )
        writeFileSync(process.env.BROWSER_FILES ?? '', JSON.stringify(Object.fromEntries(files)))
      },
    },
    viteReact(),
  ],

  // The browser shell in a few files, not one: since Vite 8.4 (Rolldown 1.3.4+) every page's shared code
  // lands in one big file, so a React or TanStack update re-downloads all of it and the browser can't
  // fetch the pieces in parallel. Groups take only `$initial` modules (a page's first load), so code
  // loaded later stays lazy. Client build only. Docs: rolldown.rs/in-depth/manual-code-splitting,
  // rolldown.rs/reference/OutputOptions.codeSplitting, vite.dev/config/build-options (rolldownOptions).
  environments: {
    client: {
      build: {
        rolldownOptions: {
          output: {
            codeSplitting: {
              groups: [
                // React itself: changes only with a React update, so it stays cached the longest.
                { name: 'framework', test: /node_modules[\\/](react|react-dom|scheduler)[\\/]/, tags: ['$initial'], priority: 3 },
                // TanStack Router, Start and Query: change with their own updates.
                { name: 'router', test: /node_modules[\\/]@tanstack[\\/]/, tags: ['$initial'], priority: 2 },
              ],
            },
          },
        },
      },
    },
  },

  resolve: {
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
  },

  // Dev only: pre-bundle every dependency the app uses at startup, so Vite doesn't re-optimize
  // mid-session (a cause of flaky end-to-end tests).
  optimizeDeps: {
    entries: ['src/routes/**/*.tsx', 'src/components/**/*.tsx'],
  },

  // Don't reload the dev server for files the app or the tests write.
  server: {
    watch: {
      ignored: ['**/.cloudflare/**', '**/.wrangler/**', '**/.pglite/**', '**/test-results/**', '**/playwright-report/**', '**/dist/**'],
    },
  },
})
