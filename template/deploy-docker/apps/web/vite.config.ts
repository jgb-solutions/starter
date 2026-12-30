import { defineConfig, type Plugin } from 'vite'
import { tanstackStart } from '@tanstack/react-start/plugin/vite'
import tailwindcss from '@tailwindcss/vite'
import viteReact from '@vitejs/plugin-react'
import { nitro } from 'nitro/vite'
import { mkdirSync, readdirSync, writeFileSync } from 'node:fs'
import { dirname, join, relative } from 'node:path'
import { fileURLToPath, URL } from 'node:url'
import { PUBLIC_FILE_HEADERS } from './src/server/cache-policy'
import { routeChunkHashes, type BundleChunk } from './src/platform/route-chunks'

/**
 * The app on Nitro's `bun` preset, run by Bun in dev and in production (as production apps on a
 * server). Vite itself runs on Bun's runtime too (`bun --bun vite`), so dev uses bun:sqlite and
 * Dragonfly exactly as production does. Requests go through src/server.ts (security headers, edge
 * cache headers, the old-assets archive, Sentry, the scheduled jobs).
 * Dev: `bun run dev`; build: `bun run build`; run: `bun run start`.
 */
const ROOT = fileURLToPath(new URL('.', import.meta.url))
/** Where the build writes which page code each route ships (src/platform/route-chunks.ts). */
const ROUTE_CHUNKS_FILE = join(ROOT, 'dist-meta/route-chunks.json')

/** Every file in public/, as URL paths: each gets the public-file cache headers below. */
function publicPaths(dir = join(ROOT, 'public')): string[] {
  const out: string[] = []
  const walk = (current: string) => {
    for (const entry of readdirSync(current, { withFileTypes: true })) {
      const path = join(current, entry.name)
      if (entry.isDirectory()) walk(path)
      else out.push(`/${relative(dir, path).split('\\').join('/')}`)
    }
  }
  try {
    walk(dir)
  } catch {
    // No public/ folder yet.
  }
  return out
}

/** Writes ROUTE_CHUNKS_FILE from the browser bundle, for the purge after a deploy. */
function routeChunks(): Plugin {
  return {
    name: 'route-chunks',
    apply: 'build',
    applyToEnvironment: (environment) => environment.name === 'client',
    writeBundle(_options, bundle) {
      const chunks: BundleChunk[] = []
      for (const output of Object.values(bundle)) {
        if (output.type === 'chunk')
          chunks.push({
            fileName: output.fileName,
            isEntry: output.isEntry,
            imports: output.imports,
            facadeModuleId: output.facadeModuleId,
          })
      }
      mkdirSync(dirname(ROUTE_CHUNKS_FILE), { recursive: true })
      writeFileSync(ROUTE_CHUNKS_FILE, JSON.stringify(routeChunkHashes(chunks), null, 2) + '\n')
    },
  }
}

export default defineConfig({
  plugins: [
    tailwindcss(),
    tanstackStart(),
    nitro({
      preset: 'bun',
      // Opens the database and applies migrations before the server takes requests (src/platform/startup.ts).
      plugins: [join(ROOT, 'src/platform/startup.ts')],
      // Hashed files: immutable for a year. A miss falls through to src/server.ts, which serves an
      // earlier build's file from the archive (src/platform/assets.ts) instead of Nitro's 404. The
      // folder named here doesn't exist on purpose: Nitro refuses to build with a public-assets
      // folder inside .output.
      publicAssets: [{ baseURL: '/assets', dir: 'public/assets', fallthrough: true, maxAge: 31536000 }],
      // Writes a .br and a .gz copy of each text file at build time; the server picks one from the
      // request's Accept-Encoding, at no CPU cost per request (Lighthouse: 362 KB of JavaScript sent
      // as 101 KB). HTML is compressed by Cloudflare in front.
      compressPublicAssets: { gzip: true, brotli: true },
      // Non-hashed public files (favicon, icons, robots.txt, share images): browsers revalidate them
      // (ETag), the edge keeps them long, and a deploy purges the ones that changed by URL.
      routeRules: Object.fromEntries(publicPaths().map((path) => [path, { headers: { ...PUBLIC_FILE_HEADERS } }])),
    }),
    // Whether this is a build made for tests (the dev server and the E2E build), written into the code, so
    // no setting of a deployed app can say so. Only such a build may trust test keys.
    {
      name: 'test-build',
      config: (_, { command }) => ({
        define: { 'import.meta.env.TEST_BUILD': JSON.stringify(command === 'serve' || process.env.E2E === '1') },
      }),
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
    routeChunks(),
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
    // One React, also once the Expo app (apps/mobile) installs its own version at the repo root.
    dedupe: ['react', 'react-dom'],
  },

  // In dev the server loads packages from node_modules as they are, so a React library at the root
  // could get the Expo app's React ("Invalid hook call"). Vite processes these instead, so they use
  // the web app's React (resolve.dedupe above). The build bundles them anyway.
  ssr: { noExternal: [/^@tanstack\/react-/, /^@sentry\/tanstackstart-react/] },

  // Dev only: pre-bundle every dependency the app uses at startup, so Vite doesn't re-optimize
  // mid-session (a cause of flaky end-to-end tests).
  optimizeDeps: {
    entries: ['src/routes/**/*.tsx', 'src/components/**/*.tsx'],
  },

  // Don't reload the dev server for files the app or the tests write.
  server: {
    watch: {
      ignored: ['**/data/**', '**/test-results/**', '**/playwright-report/**', '**/.output/**', '**/dist-meta/**'],
    },
  },
})
