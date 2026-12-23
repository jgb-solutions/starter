/**
 * Compiles the built server (`bun run build` writes .output/server) into one executable, dist/server:
 * Bun itself and the server code, compiled ahead of time to machine code (`bun compile`), in a single file. The image runs it (Dockerfile) and so do
 * the browser tests (playwright.config.ts), so they test what production runs.
 *   bun run build && bun run compile && ./dist/server
 *
 * Why: the server starts without reading, parsing or compiling its JavaScript (it is compiled
 * here), uses less memory, and the image needs no Bun, no node_modules and no shell (docs/BUN-COMPILE.md
 * has the numbers). The static files stay on disk in .output/public, beside it: Nitro serves them from
 * there (src/platform/startup.ts), and the assets archive and the purge after a deploy read them.
 *
 * Docs: bun.com/docs/compiler/executables. AOT can't cross-compile, so the binary is built on the image's
 * own platform by the Bun the image pins.
 * The shared options, and why NODE_ENV stays a run-time read: compile-options.ts.
 */
import { join } from 'node:path'
import { compileOptions, compileSettings } from './compile-options'

const ROOT = join(import.meta.dir, '..')
const OUTFILE = join(ROOT, 'dist/server')
/** The executable's entry point, kept in memory: it isn't a source file of the app. */
const ENTRY = join(ROOT, 'server-binary.ts')
const ENTRY_SOURCE = `
import { healthcheck } from './src/platform/healthcheck.ts'

// The image's HEALTHCHECK runs the binary with --healthcheck: it asks the running server, then exits.
if (process.argv.includes('--healthcheck')) process.exit(await healthcheck())

// Otherwise this is the server: Nitro's output, from \`bun run build\`.
await import('./.output/server/index.mjs')
`

if (!(await Bun.file(join(ROOT, '.output/server/index.mjs')).exists())) {
  console.error('No .output/server/index.mjs: run `bun run build` first.')
  process.exit(1)
}

const started = performance.now()
const result = await Bun.build({
  entrypoints: [ENTRY],
  files: { [ENTRY]: ENTRY_SOURCE },
  ...compileOptions,
  // Embedded in the executable (compressed), so errors point at the built server's lines. Bun also writes
  // dist/server.map beside it; the image doesn't need it.
  sourcemap: 'linked',
  compile: {
    ...compileSettings,
    outfile: OUTFILE,
    // Settings come from the container's environment only: a stray .env or bunfig.toml in the working
    // folder must not change production (and the start skips looking for them).
    autoloadDotenv: false,
    autoloadBunfig: false,
  },
})

if (!result.success) {
  for (const log of result.logs) console.error(log)
  process.exit(1)
}
const size = Bun.file(OUTFILE).size
console.log(`compiled ${OUTFILE} (${(size / 1024 / 1024).toFixed(1)} MB) in ${((performance.now() - started) / 1000).toFixed(1)} s`)
