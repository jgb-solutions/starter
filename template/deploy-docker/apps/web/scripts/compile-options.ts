/**
 * The Bun.build options compile.ts uses for the server binary, kept here so a test can build with exactly
 * the same ones (compile-options.test.ts).
 *
 * `process.env.NODE_ENV` stays a run-time read. Left to itself, Bun's bundler writes in the value it sees
 * at build time ("development" unless told otherwise), so every `NODE_ENV === 'production'` check in the
 * code it bundles would be false in production (Bun 1.4.5; Cinetta lost its metrics and error reports to
 * it, 2026-12-13). Nitro's production build folds most of the app's own checks before compile.ts runs; this
 * keeps the files compile.ts bundles itself, and any package read, honest.
 * bun.com/docs/bundler: `define`.
 */
export const compileOptions = {
  target: 'bun',
  // ESM bytecode: with --compile, Bun stores each module's imports and exports too, so nothing is parsed at start.
  format: 'esm',
  bytecode: true,
  // Whitespace and syntax only: renamed identifiers would show as one-letter function names in stack traces
  // and Sentry reports (keepNames doesn't change that), for under 1 MB saved.
  minify: { whitespace: true, syntax: true },
  define: { 'process.env.NODE_ENV': 'process.env.NODE_ENV' },
} as const
