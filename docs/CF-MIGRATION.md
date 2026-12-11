# Moving a Cloudflare project from Wrangler to cf

> cf 1.0 can't run on Bun, so **cf and Vite run on Node 26 (the latest release, also LTS), and only they**: every
> other tool stays on Bun. The starter's templates use this setup (TanStack-on-Cloudflare, and the Worker add-on on
> TanStack-on-Bun); copy from them.

`cf` (Cloudflare's CLI, 1.0, GA) replaces Wrangler. Migrate one Worker at a time, one pull request per repo, and take
the next Worker only after the previous one is merged and checked on production.

Sources (read them before starting; the docs win when they disagree with this page):

- [cf for Wrangler users](https://developers.cloudflare.com/cf/wrangler/),
  [Migrate a Wrangler project](https://developers.cloudflare.com/cf/wrangler/migrate/),
  [Wrangler to cf reference](https://developers.cloudflare.com/cf/wrangler/reference/)
- [Develop, build, and deploy](https://developers.cloudflare.com/cf/projects/),
  [Programmatic configuration](https://developers.cloudflare.com/cf/projects/cloudflare-config/),
  [Use cf in CI](https://developers.cloudflare.com/cf/ci/)
- [Workers Builds configuration](https://developers.cloudflare.com/workers/ci-cd/builds/configuration/) and
  [build image](https://developers.cloudflare.com/workers/ci-cd/builds/build-image/)
- The official `cf-cli` skill (vendored in the template's `.claude/skills`; elsewhere `bunx skills add cloudflare/skills
-s cf-cli -a claude-code`, replacing the `wrangler` skill). Its "Bun is not supported" line holds; its "use wrangler
  for tail and secrets" lines are older than cf 1.0's reference (`cf observability tail`, `cf workers secrets update`).
- `cf cli search "<task>"` and `<command> --help` for any command. Keep search queries anonymous: the action and the
  resource type only, never names, domains or ids.

## Why Node, and only there

cf 1.0 and `@cloudflare/vite-plugin` 2.0 load `cloudflare.config.ts` through Node's `module.registerHooks`, which
Bun doesn't have. On Bun they stop with "cloudflare.config.ts loading is not supported on Bun. Please use Node.js
v22.18.0 or higher". Cloudflare closed Bun support as won't-do (cloudflare/cf#252) until Bun ships the hooks
(oven-sh/bun#27369). Check that issue on each Bun release: once it ships, these commands go back to `bun --bun`.

**On Node (26, pinned in `.nvmrc`; cf supports 22.23+, 24.22+ and 26.12+):** everything that loads `cloudflare.config.ts`:

| Task                                        | Command                                                                |
| ------------------------------------------- | ---------------------------------------------------------------------- |
| Dev server                                  | `cf dev` (runs `vite dev` with the Vite plugin)                        |
| Build                                       | `cf build` (writes `.cloudflare/output/v1/`)                           |
| Preview a build locally (E2E)               | `vite preview`                                                         |
| Deploy (Workers Builds only, never by hand) | `cf deploy --prebuilt`                                                 |
| Upload a version with no traffic            | `cf workers versions create`                                           |
| Branch preview (Workers Builds)             | `cf previews deploy`                                                   |
| D1 migrations                               | `cf d1 migrations apply <D1_ID> --dir drizzle [--local]`               |
| Worker types                                | `cf workers types` (the Vite plugin also writes them on dev and build) |

In package scripts, write `cf …` and `vite …` **without** `bun --bun`: `bun run` then honours their `#!/usr/bin/env
node` line and runs them on Node. Everything else stays on Bun: `bun install`, `bun test`, `bun check`, `bun fmt`,
`bun --bun eslint`, `bun --bun playwright test` (its web server command runs the Node commands above), and the
project's own scripts (`bun scripts/…`).

**Pin Node 26:** a `.nvmrc` file at the repo root (`26.15.0` in the template). CI reads it with
`actions/setup-node` (`node-version-file: .nvmrc`), Workers Builds with the build variable `NODE_VERSION` = `26`, and nvm, fnm or mise on a Mac. Use the latest Node release: with nvm, `nvm install node` installs it and `nvm use` in a project picks up its `.nvmrc`. When a new Node release comes out, bump `.nvmrc` (cf's `engines` must include it).
A global `cf` hands each command to the project's own copy, so every machine runs the version in `package.json`.

## Before you start

1. Read this guide, the sources above, and the project's `docs/LESSONS.md` and `CLOUDFLARE.md`.
2. Write down the Worker as it is today, from `wrangler.jsonc` and the dashboard: name, routes and custom
   domains, `workers_dev` and `preview_urls`, compatibility date and flags, vars, secret **names**
   (`cf workers secrets list --worker <name>`), crons, Durable Object classes and their storage (SQLite or KV),
   Workflows, Queues, D1/KV/R2/Hyperdrive ids, observability, limits, placement, and the Workers Builds settings
   (build, deploy and preview commands, root directory, build variables).
3. Work in a worktree: `git worktree add -b chore/cf-migrate .worktrees/cf-migrate origin/main`. Commit before
   running `cf migrate`: it refuses a dirty worktree.

## 1. Migrate the config

From the folder that holds `wrangler.jsonc` (`apps/web` in a monorepo):

```sh
cf migrate --dry-run   # lists the files it would change and the follow-up items; exits 1 while [required] items remain
cf migrate             # writes cloudflare.config.ts, adds cf and @cloudflare/vite-plugin@^2 to package.json
```

On a TanStack Start app, cf detects the framework, keeps the Vite bundler, upgrades the Vite plugin to 2.x (which
doesn't depend on Wrangler), adds `.cloudflare/types` to `tsconfig.json` and writes a `.gitignore` in the app
folder. The dry run prints a default config from framework detection; the real run reads `wrangler.jsonc`, so
judge the result, not the preview.

Then, by hand:

- **Pin versions.** `cf migrate` writes `^` ranges: pin `cf` and `@cloudflare/vite-plugin` to exact versions (and add
  them to the catalog where the project has one).
- **Resolve every `TODO(@cloudflare)`** and delete the `throw new Error("Migration incomplete…")` at the top.
- **Durable Objects:** `migrations` isn't converted. Under `worker.exports`, declare every class that is live today,
  with its current storage: `exports.durableObject({ storage: 'sqlite' })` for `new_sqlite_classes`, `'legacy-kv'`
  for `new_classes`. Don't copy renames or deletions already applied. Check each `bindings.durableObject({ worker,
exportName })`. A change to a class's lifecycle (create, rename, delete, transfer) still gets its own PR and needs
  `cf deploy`, not a version upload.
- **Workflows:** `exports.workflow({ name })` in the Worker that defines it, plus `bindings.workflow({ name, worker,
exportName })`. Containers: `defineContainer()` (see the reference page).
- **D1:** `migrations_dir` isn't converted. Use `--dir drizzle` on `cf d1 migrations apply` (Drizzle's flat layout;
  the nested one needs `--pattern "drizzle/*/migration.sql"`). cf takes the database **id**, never its name or
  binding, and rejects the all-zero placeholder id: a template placeholder must look like a real UUID
  (`00000000-0000-4000-8000-000000000000`).
- **Vars and secrets:** vars become `bindings.text()` / `bindings.json()`. Declare each secret the Worker reads as
  `bindings.secret()` so it's typed. `.dev.vars` still works under `cf dev`.
- **Vite plugin 2.0 options:** `cloudflare({ viteEnvironment: { name: 'ssr' }, persistState })` stays. The `config`
  option is now `(loaded) => CloudflareConfig` and must return the whole config: move E2E overrides (the
  `-e2e-build` name, no routes, no crons, no workers.dev, no preview URLs) into `cloudflare.config.ts` itself, behind
  `process.env.E2E`. Local state moves from `.wrangler/state` to `.cloudflare/state`; E2E state from `.wrangler/e2e`
  to `.cloudflare/e2e`.
- **Remote-only bindings** (Analytics SQL, AI…): set `dev: { remote: true }` only where the old config had
  `remote: true`, and keep `remoteBindings: !process.env.E2E` in `vite.config.ts` where the project had it.
- **Remove Wrangler:** delete `wrangler.jsonc`, the generated `worker-configuration.d.ts` (types now live in
  `.cloudflare/types/index.d.ts`), the `wrangler` dev dependency, and add `.cloudflare/` to the ignore lists (git,
  Prettier, ESLint, Docker, Vite's watcher: Build Output, types and local state live there). Keep `.wrangler` there
  too: Miniflare still writes `.wrangler/cache/cf.json` under cf. Keep Wrangler only if a command the project
  needs has no cf equivalent, and say which in the PR.
- **Miniflare's undici fix:** it was only for Miniflare under `bun --bun`. Once cf and Vite run on Node, nothing starts
  Miniflare on Bun: delete `scripts/fix-miniflare-undici.ts`, its postinstall entry, its CI step and knip's `undici`
  ignore (the template did).
- **Workers without Vite** (a plain `src/index.ts`): `cf build` needs a dev
  server package. Add `vite` and `@cloudflare/vite-plugin` with a two-line `vite.config.ts`
  (`plugins: [cloudflare()]`), as the template's Worker add-on does (`template/worker/apps/worker`). cf's other
  option, the Wrangler bundler, would keep Wrangler.
- **package.json** (in the app folder):

  ```json
  {
    "type": "module",
    "engines": { "node": ">=22.18" },
    "scripts": {
      "dev": "bun scripts/d1-migrate.ts --local && cf dev",
      "build": "cf build",
      "preview": "vite preview",
      "deploy": "cf deploy",
      "db:migrate:local": "bun scripts/d1-migrate.ts --local",
      "db:migrate": "bun scripts/d1-migrate.ts",
      "cf-typegen": "cf workers types",
      "typecheck": "cf workers types --quiet && bun check"
    }
  }
  ```

  `scripts/d1-migrate.ts` (copy it from `template/db-d1/apps/web/scripts/`) reads `D1_ID` from `cloudflare.config.ts`,
  so the id is written once, and runs `cf d1 migrations apply <D1_ID> --dir drizzle` with the arguments it gets.
  Export the id from the config (`export const D1_ID = '…'`). `typecheck` generates `.cloudflare/types` first: the
  folder is ignored by git, so a fresh clone (CI) has no Worker types until then. `deploy` is for the very first
  deploy or an emergency only; merges deploy through Workers Builds. Keep any pre-build steps chained before
  `cf build` (`cf build` runs Vite directly, not the `build` script). Without `"type": "module"`, Node warns each
  time cf loads the config.

- **Let Node be Node.** `apps/web/bunfig.toml`'s `[run] bun = true` makes Bun answer for `node` in that folder (and
  for everything started from it, Playwright's web server included), so `cf` and `vite` would land on Bun and fail:
  remove it, and say why in a comment (the other tools already start with `bun --bun` in scripts). `bun --bun
playwright test` still puts a `node` that is really Bun at the front of PATH (a `bun-node-*` folder) for everything
  Playwright starts, so the E2E web server gets PATH without it (`env: { …, PATH }` in `playwright.config.ts`), and
  scripts that start cf from a test (`admin:promote`, `d1-migrate.ts`) drop it too; copy the template's versions. The
  web server command is then plain
  `rm -rf .cloudflare/e2e && bun scripts/d1-migrate.ts --local --persist-to .cloudflare/e2e && vite build && vite preview …`.
  `bun run check:runtime` must accept a bare `cf` or `vite` in workspaces that depend on `cf` (copy the template's
  `scripts/check-runtime.ts`).
- **CI:** add `actions/setup-node@v4` with `node-version-file: .nvmrc` after `setup-bun`, in every job that
  builds, typechecks or runs E2E (the template's `.github/workflows/ci.yml`).
- **Other files that call Wrangler:** E2E web server commands, `e2e/teardown.ts` (it now deletes `dist` and
  `.cloudflare/output`, so a test build can never be deployed), scripts that ran `wrangler d1 execute` (use
  `cf d1 raw <D1_ID> --sql … --params …`: it takes bound parameters, and works `--local` with `--persist-to`; the
  template's `admin-promote` script shows it), docs, README, CLAUDE.md, ESLint and Prettier
  ignores. `grep -rni wrangler . --exclude-dir=node_modules` must come back empty, or each hit explained.

**List every difference** between `wrangler.jsonc` and `cloudflare.config.ts` in the PR, field by field: name,
entrypoint, compat date and flags, routes and domains, workers.dev and preview URLs, vars, secret names, crons, DO
classes and storage, Workflows, Queues, D1/KV/R2 ids, observability, limits, placement. Anything other than
"same" needs a reason.

## 2. Check it locally

Locally:

1. `bun install`, then `bun run dev` and open the home page, one detail page and `/api/health` (the version id comes
   from the version-metadata binding).
2. `bun run build` (`cf build`), then `cf deploy --dry-run`: it validates the build and prints the bindings it would
   deploy, without credentials or uploads. Compare that list with the one you wrote down.
3. The repo's own checks: `bun run lint`, `bun check`, `bun test`, `bun fmt --check`, knip, the bundle budget, and
   E2E where the project has it (on CI's runners when the project's CI runs it).

## 3. Test a version with no traffic

Before anything reaches production, upload a version that serves no traffic and compare it with the live site:

```sh
cf workers versions create --message "cf migration check"   # needs CLOUDFLARE_API_TOKEN; prints the version and its preview URL
```

This is not a deploy: production keeps serving the current version. But a version uses the **same bindings and
data** as production, so before you test it:

- Requests to its preview URL read and write the real D1, KV and R2: send only reads (GET pages and read-only
  endpoints). No sign-ups, no forms, no admin actions.
- Crons, queue consumers and Durable Object alarms don't run on a version that isn't deployed.
- **Secrets:** check that the version still has every secret the live one has
  (`cf workers secrets list --worker <name>` and the version's bindings in the dashboard). Secrets set on the Worker
  carried over between Wrangler deploys; confirm cf does the same before the switch, and list the result in the PR.
  `/api/health` with the health token (or any page that needs a secret) proves it at runtime.
- If the Worker's preview URLs are off (`previewUrls: false`), turn them on in the same PR only if the project's maintainers agree;
  otherwise test through `cf previews deploy` on the branch (Workers Builds does this for the PR).

Smoke-test the version's URL against the live one: the key pages and endpoints (home, one detail page, search,
`/api/health`, `robots.txt`, `sitemap.xml`), status codes, and headers (`content-security-policy`,
`cache-control`, `cloudflare-cdn-cache-control`). Record the results in the PR.

## 4. Switch Workers Builds (at merge time)

Workers Builds stores its commands in the dashboard, not in the repo, so the PR says exactly what changes and
whoever merges makes the change. In a Bun monorepo (root directory `/`):

| Setting                                   | Before                                                                                               | After                                                                     |
| ----------------------------------------- | ---------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------- |
| Build command                             | `bun run --filter ./apps/web build`                                                                  | `bun run --filter ./apps/web build` (its script now ends with `cf build`) |
| Deploy command                            | `cd apps/web && bunx --bun wrangler d1 migrations apply <db> --remote && bunx --bun wrangler deploy` | `cd apps/web && bun run db:migrate && bunx cf deploy --prebuilt`          |
| Preview command (non-production branches) | `cd apps/web && bunx --bun wrangler preview` or `… versions upload`                                  | `cd apps/web && bunx cf previews deploy`                                  |
| Build variable                            | (none)                                                                                               | `NODE_VERSION` = `26` (Node 26, as `.nvmrc`; the image's default is 24)   |

`bunx cf` without `--bun` runs cf on Node, on purpose. The `cd apps/web` must come first, or cf can't find
`cloudflare.config.ts`. A project without D1 drops the migrations part. `cf deploy --prebuilt` deploys exactly what
the build command built; if the project chains extra build steps, they stay in the `build` script.

## 5. Ready line, merge, and production

In the pull request, give:

- **Config diff:** the field-by-field list, or "identical".
- **Smoke:** the version's URL against production, page by page, with status codes and headers.
- **Workers Builds:** the exact before/after settings above.
- **Wrangler:** "removed", or which command still needs it and why.

After the merge and the Workers Builds switch:

1. Wait for the Workers Builds deploy to finish; read the end of its log (a failed trigger update can leave a
   half-deployed Worker).
2. Check production: the pages the change touched, home, one detail page, search, `/api/health` showing the new
   version id; no console errors; a phone and a desktop width.
3. `cf observability tail --worker <name>` for a few minutes (Workers Logs must be on): no error spike. Check that
   crons fired at their next time, and Durable Objects and Workflows answer.
4. Run the project's live checks (`bun run seo:live`, smoke scripts).
5. If anything is off, roll back at once (dashboard → the Worker → Deployments → the previous version → Rollback;
   check `cf workers deployments create --help` for the command), then fix forward.
6. Note what you checked, with the URLs, in the PR. Delete the worktree and add any lesson to `docs/LESSONS.md`.

## Command map

| Wrangler                                           | cf                                                                                       |
| -------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| `wrangler dev` / `vite dev`                        | `cf dev`                                                                                 |
| `vite build`                                       | `cf build`                                                                               |
| `wrangler deploy`                                  | `cf deploy` (Workers Builds: `cf deploy --prebuilt`)                                     |
| `wrangler versions upload`                         | `cf workers versions create`                                                             |
| `wrangler preview`                                 | `cf previews deploy`                                                                     |
| `wrangler types`                                   | `cf workers types`                                                                       |
| `wrangler d1 migrations apply DB --local/--remote` | `cf d1 migrations apply <D1_ID> --dir drizzle [--local]` (remote by default)             |
| `wrangler d1 execute DB --command …`               | `cf d1 raw <D1_ID> --sql … [--params …]` (`cf d1 query` has no `--local`)                |
| `wrangler d1 export`                               | `cf cli search "export a D1 database"`                                                   |
| `wrangler secret put X`                            | `cf workers secrets update X --worker <name>` (CI: `--type secret_text`, value on stdin) |
| `wrangler tail`                                    | `cf observability tail --worker <name>` (Workers Logs on)                                |
| `wrangler rollback`                                | dashboard → Deployments → Rollback, or `cf workers deployments create`                   |
| `--env staging`                                    | `--mode staging` (a `switch (ctx.mode)` in `cloudflare.config.ts`)                       |
| `wrangler login`                                   | `cf auth login` (its own credentials; CI: `CLOUDFLARE_API_TOKEN`)                        |

Tried on a throwaway project: `cf dev` with D1, `cf build`, `cf deploy --prebuilt --dry-run`, and E2E on
the new state folder (67 tests pass); `cf d1 raw --params` on a local database (bound parameters work); a plain
Worker built and dry-run deployed through the Vite plugin. Then the starter's own checks on both stacks (its CI).
Not yet tried: `cf previews deploy` from Workers Builds, and whether cf keeps a Worker's existing secrets on
deploy. The first real migration checks both; update this guide with what it finds.
