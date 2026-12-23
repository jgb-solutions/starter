# The compiled server (`bun compile`, ahead-of-time)

TanStack-on-Bun runs in production as **one executable**: Bun itself plus the server's code compiled to
machine code ahead of time (`bun compile` = `bun build --compile --aot`), made from the build by `apps/web/scripts/compile.ts` (`bun run compile` → `apps/web/dist/server`).
The image holds that file, the static files, the migrations and nothing else: no Bun install, no
node_modules, no shell (a distroless base). The browser tests run the same file.

Why (the owner, 2026-12-12: speed and quality before size): the server starts without reading, parsing or
compiling its JavaScript, it uses less memory, and the image is smaller and has less in it to attack.
Measured on the starter: see the table in the pull request that brought it (starter, "Compile the Bun
server into one binary"), and record each app's own before and after when it adopts this.

**Why AOT, not bytecode** (Control Center's benchmark on Cinetta, 2026-12-18, 3 CPU container): Bun 1.4.5 bytecode: 150 MB
binary, idle 103 MB, peak 294 MB, JSON route 2,823 req/s. Bun 1.5.0 bytecode: 201 MB, 1,733 req/s. Bun 1.5.0 AOT: 139 MB, idle
73 MB, peak 117 MB, 2,718 req/s, static files served correctly; the cost is build time (about 17 s against 4 s). AOT can't
cross-compile, so the image compiles on its own architecture (linux x64). With AOT, modules and `--asset` files keep their
on-disk layout, and `.env` and `bunfig.toml` are not read.

Docs: [single-file executables](https://bun.com/docs/compiler/executables). Check `bun build --help` before using a
flag from the docs: they can run ahead of the release.

## How it fits together

| Piece | Where | What it does |
| --- | --- | --- |
| Compile | `apps/web/scripts/compile.ts` | `Bun.build` with `compile: { aot: true }` (no `bytecode`), `format: 'esm'`, whitespace and syntax minifying (identifier names kept for readable stack traces), an embedded source map, and no `.env` or `bunfig.toml` loading at run time. Its entry (kept in memory) runs the healthcheck or imports `.output/server/index.mjs`. |
| Static files | `src/platform/startup.ts` | Nitro looks for `.output/public` next to its own module, which is inside the executable (`/$bunfs/…`); the plugin points it at the files on disk. `PUBLIC_DIR` moves them. |
| Healthcheck | `src/platform/healthcheck.ts` | No `bun -e` or curl in the image: `HEALTHCHECK CMD ["/app/server", "--healthcheck"]` asks `/api/health` on its own port and exits 0 or 1. |
| Image | `Dockerfile` | Build stage `oven/bun:<version>` runs `bun run build && bun run compile`; the runtime stage is `gcr.io/distroless/base-nossl-debian13` (pinned by digest), `USER 1000:1000`, `ENTRYPOINT ["/app/server"]`. |
| Jobs | `src/server.ts` | `Bun.cron(pattern, run, { tz: 'UTC' })` replaces croner: a run never overlaps the last, and `.stop()` ends it on shutdown. |
| Browser tests | `playwright.config.ts` | `bun run build && bun run compile && ./dist/server`. |
| CI | starter's `check-variants --image-only` | Builds the image, runs it, waits for the HEALTHCHECK, checks `/`, `/api/health`, a public file, a precompressed `/assets` file, a 404, the user and a clean stop. |

## Adopting it in an existing Bun app (one PR per app)

1. **Measure first** on the current image, with the app's own pages: cold start (start to the first 200),
   req/s with p50 and p99 on `/` and one data route, idle and peak RSS, image size. At least 2 rounds on a
   quiet machine (load under 0.5, never VPS 2); more than ±10% between rounds means it wasn't quiet.
2. Copy from a fresh starter project: `apps/web/scripts/compile.ts`, `src/platform/healthcheck.ts` and
   its test, the `pointNitroAtPublicFiles` part of `src/platform/startup.ts`, the `Dockerfile`, the
   `compile` script in `apps/web/package.json`, and the `webServer.command` of `playwright.config.ts`.
3. Replace croner with `Bun.cron` if the app uses it (five-field patterns or `@daily`-style nicknames;
   croner's seconds field and `startAt`/`maxRuns` options don't exist there), then `bun remove croner`.
4. **Check what the server loads from disk at run time.** Bundled code is inside the binary, files aren't:
   anything read with `fs`/`Bun.file` relative to `import.meta.url`, `__dirname` or the module (templates,
   fonts for share images, data files, `.node` addons, Workers) needs either an absolute path from the
   environment (as `MIGRATIONS_DIR`) and a `COPY` into the image, or embedding (`--asset`, or
   `import x from './file' with { type: 'file' }`). A dynamic `import()` or `require()` of a computed name
   isn't bundled.
5. **Native modules:** `bun:sqlite` and `Bun.RedisClient` are built in. A package with a `.node` addon
   (sharp, argon2, canvas…) must be required by a static path so `--compile` embeds it, and its shared
   libraries must exist in the distroless image; prefer Bun's own APIs (`Bun.password`, `Bun.CryptoHasher`).
   A package that picks its `.node` file by a computed name at run time (`@resvg/resvg-js` loads
   `resvg.<platform>.node`) can't be embedded: switch to its WebAssembly build. Musivo's share cards moved to
   `@resvg/resvg-wasm`, with the `.wasm` inlined as base64 by a small Vite plugin (Vite 8 refuses `?inline` on
   `.wasm`; musivo#345, `apps/web/plugins/resvg-wasm.ts`) and `initWasm()` called once. The cards came out
   pixel-identical and the same byte size. The memory is freed after each render (`.free()` on the image and
   the renderer).
6. **One-off commands become subcommands of the binary.** The image has no `bun` and no shell, so a script
   run in the container (`bun scripts/create-admin.ts …`) can't run there any more. Give it an exported
   function that returns an exit code instead of calling `process.exit`, and dispatch it from
   `compile.ts`'s entry before the server loads, as `--healthcheck` is:
   `/app/server --create-admin --username you --sqlite /data/<app>.sqlite` (musivo#345). Parse the
   arguments with `parseArgs({ strict: true })` in a function of their own, and test it. Read a password
   only from stdin (`--password-stdin`), never from an argument.
   **Secrets sourced by a shell** (`entrypoint: sh -c '. /run/secret.env && exec bun …'`) need the same
   care: the binary reads the file itself before the server loads (Musivo's `SECRETS_ENV_FILE`,
   `src/server/env-file.ts`), and the custom command is removed in Dokploy **in the same step as the
   merge**, since the old image needs it and the new one can't run it.
7. Build the image, run it with the app's real environment (minus secrets), and check the pages, a static
   file, `/api/health`, the logs and `docker inspect --format '{{.State.Health.Status}}'`. Run the browser
   tests (they now run the binary).
8. **Measure again**, put the before and after table in the PR, and ship it through Control Center as usual.
   After the deploy, check the live site and that the container reports healthy in Dokploy.

## Things to know

- **AOT output is tied to the machine and Bun that made it** (no cross-compiling). The Dockerfile builds and
  compiles with the same pinned `oven/bun` image on the target architecture, so a Bun upgrade is a rebuild,
  never a copied binary. `--explain` lists code that compiled to a slow path.
- **The data volume stays writable:** the image runs as UID 1000, the `bun` user of the old `oven/bun`
  images, so `/srv/apps/<app>/data` keeps its owner.
- **Settings come from the environment only.** The binary doesn't read `.env` or `bunfig.toml` at run time
  (`autoloadDotenv: false`, `autoloadBunfig: false`).
- **No shell in the container.** `docker exec … sh` doesn't work. To look inside, run the same image on the
  distroless `:debug` base locally, or read the logs and `/api/health` (with `HEALTH_TOKEN` for the detail).
- **Reading `/metrics` on the server.** `docker exec <container> bun -e 'fetch(…)'` no longer works (no
  `bun` in the image). Run a throwaway container in the app container's network namespace instead, from
  the VPS: `docker run --rm --network container:<container> busybox wget -qO- http://127.0.0.1:9464/metrics`.
  It sees the same localhost as the app, publishes nothing, and goes away when it exits. A scraper on
  `dokploy-network` keeps reading `<app>-web:9464` as before.
- **CI without a Docker daemon.** A runner with only BuildKit (a remote builder) can't `docker run` the
  image. Export its files instead (`outputs: type=local,dest=image-files`), run `image-files/app/server`
  from them with the Dockerfile's ENV, and check USER, HEALTHCHECK and ENTRYPOINT in the Dockerfile's text;
  then push the same build (all cached) only after that passes (musivo#345, `scripts/image-smoke.ts`).
- **`NODE_ENV` stays a run-time read** (`define` in `apps/web/scripts/compile-options.ts`). Without it, Bun's
  bundler writes in the value it sees at build time, `"development"`, so every `NODE_ENV === 'production'`
  check in what it bundles is false in production (Bun 1.4.5; Cinetta lost metrics and error reports to it).
  `compile-options.test.ts` builds a tiny binary with the same options and fails if the value is baked in.
  An app adopting the compiled server copies both files with `compile.ts`.
- **Stack traces** point at the built server's code (the source map is embedded), as before.
- **Bun.serve options** (`idleTimeout`, …): Nitro passes them only from a root `server.ts` entry with a
  default-export object, which these apps don't have; Bun's defaults apply, as before.

- **`aotAllowCodeFromDisk` is on:** takumi (share cards) loads its renderer with a computed `require` of `TAKUMI_CORE_TARGET`, a `.node` file beside the binary. AOT refuses code that isn't in the executable unless this is set (found by CI: share cards returned 500 without it). It makes the binary somewhat larger and slower.

## Later

- `--trim`: with AOT it saved only 0.4 MB in the benchmark; not used.
- `--aot-record-order` / `--aot-order` (lay the code out by what the start uses): worth trying per app
  once the binary is in.
