# starter

A template for new web projects, by JGB Solutions, MIT licensed. TanStack Start (React) on one of two stacks: **TanStack-on-Cloudflare** (Workers with D1) or **TanStack-on-Bun** (`bun:sqlite` in Docker on your own server). Both come with Drizzle and SQLite, SEO, a strict CSP, tests and CI. Optional add-ons: an Expo mobile app, accounts with an admin panel (Better Auth), and on Bun, a Worker that proxies to Cloudflare. Static sites aren't made from the starter ([docs/STATIC-SITES.md](docs/STATIC-SITES.md)).

## How it works

![How starter works](architecture/starter-architecture.png)

The source and how to update it: [architecture/](architecture/README.md).

## Pick a stack

| Stack                    | Deploys to                          | Database                                                       | Pick it when                                                                | Rough cost to start     |
| ------------------------ | ----------------------------------- | -------------------------------------------------------------- | --------------------------------------------------------------------------- | ----------------------- |
| `TanStack-on-Cloudflare` | Cloudflare Workers (Workers Builds) | SQLite: D1, up to 10 GB per database                           | Small to medium apps, mostly reads, lowest cost, Durable Objects and Queues | $5/month (Workers Paid) |
| `TanStack-on-Bun`        | Docker on your own server           | SQLite: a `bun:sqlite` file with Litestream backups; Dragonfly | Apps that outgrow Workers limits or need long jobs, big files, native code  | A small server          |

Not every project suits Cloudflare Workers or D1. Compare the costs and limits for the project before picking. Both come with Drizzle and SQLite; add another database only when a project needs one. Postgres, Vercel, Clerk, SPA mode and the no-database setup are not part of the starter.

Every page is server-rendered (SSR) or prerendered, which search engines and link previews need.

## Create a project

```bash
bun install
bun scripts/create.ts ../my-project --stack TanStack-on-Cloudflare --name "My Project" --description "What it does."
```

- `--stack TanStack-on-Cloudflare` or `--stack TanStack-on-Bun` (any case). `--accounts`, `--mobile` and `--worker` (Bun only) add the add-ons. The rules are in `scripts/lib/stacks.ts`.
- Removed options (`--db`, `--deploy`, `--auth clerk`, `--variant cloudflare-postgres|vercel-postgres`) are refused with one line. `--auth better-auth` and `--upstream` still work, with a warning naming the new flag. `--variant cloudflare-d1|bun-sqlite` still works, deprecated.
- The folder can already exist (with a `docs/` folder, a README…). Existing files are never overwritten; the script lists them so they can be merged by hand.
- It installs dependencies, sets up git, and records the stack, add-ons and template version in `.starter.json` (version 2; the add-on scripts also read the old `variant` files).
- Then: `cd ../my-project && bun run dev`.

## Add the mobile app (only when asked)

```bash
bun scripts/add-mobile.ts ../my-project --bundle-id solutions.jgb.myproject
```

Adds `apps/mobile` (Expo, Expo Router) that shares `packages/core` with the website, and a root `bun run dev:mobile`. Expo needs Node.js 22.13 or newer. With accounts (in either order: `add-mobile` after `add-admin`, or the reverse), the app also signs in to them: `scripts/lib/mobile-accounts.ts` copies `template/mobile-accounts` (sign-in, sign-up and account screens, kit's `createMobileAuth` with secure storage). "Continue with Google" comes with the app's own Android module (`modules/google-credential`, shown only in builds that have it); passkeys in the app wait for its signing. `template/mobile-accounts.md` says how.

## Add accounts and an admin panel (when a project needs them)

```bash
bun scripts/add-admin.ts ../my-project
```

Better Auth, on both stacks (or `--accounts` on `create.ts`), set up by `@jgb-solutions/kit`'s standard preset (`kit/auth`), the same in every app: users in the app's own SQLite database, its own sign-in, sign-up and account pages, username or email with a password, passkeys, and Google sign-in when its keys are set; still no emails sent (no confirmation, no reset link). Passwords are argon2id with `Bun.password` on Bun, Better Auth's scrypt on Workers; roles and bans come through the admin plugin. A forgotten password is replaced by a passkey, or an admin sets a new one on `/admin/users`. The first admin signs up, then runs `bun run admin:promote <username>`. Its E2E needs nothing external; a virtual authenticator tests passkeys.

It gives the project `docs/ADMIN.md`, an "Accounts" section in its privacy policy, `/admin`, and the RPC router's `context.user`: `requireUser` and `requireAdmin` know the caller by the site's cookie or an app's Bearer token, and `account.me` is the app's "who am I".

## Add the Worker (TanStack-on-Bun: the app's proxy to Cloudflare)

```bash
bun scripts/add-worker.ts ../my-project
```

The app runs on your own server, so whatever it needs from Cloudflare goes through this Worker: Cloudflare's services through the Worker's bindings (KV, R2, Queues, AI Gateway, cache purges…), and every call to an outside source, so public data never goes out from your server's IP. This adds `apps/worker`, a Cloudflare Worker (`<app>-worker`, on its `workers.dev` address) serving a typed oRPC contract (`packages/core/src/worker/`, with `ping` and the `kv` example) to server-side callers only, behind `Authorization: Bearer <WORKER_SECRET>`. Each Cloudflare service has its own folder, and its binding goes into `wrangler.jsonc` only when the app uses it; until then its procedures answer `NOT_SET_UP`. Each source call is one procedure that builds its own URL; `fromSource` adds your User-Agent, drops cookies, follows one same-host redirect, applies an optional rate limit and checks the answer, with typed `UPSTREAM` (the source failed) and `BAD_ANSWER` errors. The app calls it through `workerClient()` (`apps/web/src/server/worker.ts`, from `WORKER_URL` and `WORKER_SECRET`). A CI job deploys it on main when it changes, once you have set a Cloudflare API token as a GitHub Actions secret; set the Worker's `WORKER_SECRET` as a secret on the Worker. Never on TanStack-on-Cloudflare, which already runs there. Adding a service or a source: the project's `apps/worker/README.md`.

## Lessons from earlier projects

Every project gets `docs/LESSONS.md` (and `docs/CLOUDFLARE.md` on Cloudflare): what earlier projects taught us, from keeping the browser bundle small to DNS and backups. Several lessons are built into the template: link preloading, no Zod in the browser, a bundle budget in CI, a skip link, the JGB Solutions footer. Add new lessons there when a project teaches something.

## What every project gets

- Monorepo: `apps/web` and `packages/core`, plus `apps/mobile` and (on Bun) `apps/worker` when added. Bun workspaces; the root scripts run each workspace's script with `bun run --workspaces` (no Turborepo).
- TanStack Start, React 19, Tailwind CSS 4 with small CSS classes of its own (no component library), Drizzle ORM.
- A local SQLite database with zero setup on both stacks (local D1, or a `bun:sqlite` file).
- SEO on every page: `seo()` sets the title, description, canonical URL, Open Graph and X tags and JSON-LD; a browser test checks every page (one h1, unique titles and descriptions, sitemap). The project README has a launch checklist (domain, share image, Search Console, Bing, Google Business Profile).
- Sharing: designed 1200×630 share images (`bun run share-images`) so links look great on WhatsApp and social media, and `<ShareButtons>` for WhatsApp, Facebook, X, Telegram, Pinterest, LinkedIn, email, copy link and the phone's share sheet.
- `CLAUDE.md` with the project rules, and `AGENTS.md` pointing other coding agents (Codex, Cursor…) to it.
- Security headers with a strict Content-Security-Policy, error reports to a Sentry-compatible server (such as Bugsink) through the app's own `/api/errors` (off until a DSN is set; `template/base/docs/ERRORS.md`), privacy-friendly analytics for the host, privacy policy page, sitemap, robots.txt, health check.
- Tests: `bun test` unit tests, Playwright browser tests against a production build with axe accessibility checks and CSP-violation checks. ESLint, knip, TypeScript checked by `bun check`, formatting by `bun fmt`.
- Bun's own tools everywhere in development: `bun test`, `bun check`, `bun fmt`, a dependency catalog, `bun ci` and `bun audit` in CI. On TanStack-on-Bun the site also runs on Bun in production. On Cloudflare Workers Bun is the toolchain only, and its runtime APIs stay out of request code.
- GitHub Actions CI running all of the above.

## Server side: one logic layer, two doors

Every project is a monorepo, and most may get a mobile app, so the server is built for both from the start, with end-to-end type safety on both doors. The example `items` feature shows the whole pattern:

| Piece           | File                                                                                            | Role                                                                                                  |
| --------------- | ----------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| Shared schemas  | `packages/core/src/items.ts`                                                                    | Zod schemas and types, used by the server, the pages and the app                                      |
| Service         | `apps/web/src/server/services/items.ts`                                                         | The logic: takes the database and input, returns data                                                 |
| Door 1: website | `apps/web/src/server/items.ts`                                                                  | TanStack Start server functions the pages call; they only call the service                            |
| RPC contract    | `packages/core/src/rpc/contract.ts`                                                             | oRPC v2, contract-first: every procedure the app can call, with input and output schemas              |
| Door 2: app     | `apps/web/src/server/rpc/router.ts`, served by `apps/web/src/routes/api/rpc.$.ts` at `/api/rpc` | Implements the contract; handlers only call the service                                               |
| Typed client    | `packages/core/src/rpc/client.ts`                                                               | `createRpcClient({ origin }).items.list()`, typed from the contract; the app and the E2E tests use it |
| Mobile screen   | `apps/mobile/src/app/index.tsx` (after `add-mobile`)                                            | `useQuery(orpc.items.list.queryOptions())` through `@orpc/tanstack-query`                             |

No REST endpoints and no untyped calls for your own apps. A public API for other people's sites can be added deliberately (oRPC can serve the same procedures over OpenAPI). Native apps don't need CORS.

## AI skills

Every project gets official skills in `.claude/skills`, so Claude follows each library's own guidance:

| Layer                      | Skills                                                                                                                                          | From                                                                                                                                |
| -------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| All                        | `orpc`, `orpc-contract`                                                                                                                         | oRPC team (v2)                                                                                                                      |
| All                        | `tanstack-*` (Router, Start, server functions, middleware, SSR…)                                                                                | Shipped inside TanStack's npm packages; synced after every install by `scripts/sync-skills.ts`, so they match the installed version |
| All                        | `vercel-react-best-practices`, `web-perf`                                                                                                       | Vercel, Cloudflare                                                                                                                  |
| All                        | `modern-web-guidance` (the guides only, at a pinned commit, with its own `SKILL.md`: no CLI, the project's browser floor and design system win) | Chrome team (GoogleChrome/modern-web-guidance, Apache-2.0)                                                                          |
| Cloudflare variants        | `cloudflare`, `cf-cli`, `workers-best-practices`                                                                                                | Cloudflare                                                                                                                          |
| Mobile (with `add-mobile`) | `expo-router`, `expo-native-ui`, `expo-ui`, `expo-design-system`, `expo-data-fetching`, `expo-upgrade`, `vercel-react-native-skills`            | Expo, Vercel                                                                                                                        |

Only first-party skills (or a core maintainer's) are used, each read before it was added (`modern-web-guidance`: 15 of its 214 guides read in full, the rest scanned for commands, installs, CDN links, hidden text and secret-like strings; see `scripts/update-skills.ts`). More of Cloudflare's skills (`flagship`, `artifacts`) are available; add one when a project needs it (see `docs/CLOUDFLARE.md`). Refresh them with `bun scripts/update-skills.ts` and review the diff before committing.

## Template layout

| Folder                                                                   | Used for                                                                                                                                            |
| ------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| `template/base`                                                          | Files both stacks get                                                                                                                               |
| `template/stack-cloudflare`, `template/db-d1`                            | TanStack-on-Cloudflare: Workers, the cf CLI (on Node), Cloudflare's skills, and D1                                                                  |
| `template/stack-bun`, `template/deploy-docker`, `template/db-sqlite-bun` | TanStack-on-Bun: the runtime (Nitro `bun`, Dragonfly, jobs), Docker on your server (image, deploy hooks, edge cache purges), SQLite with Litestream |
| `template/worker`                                                        | The Worker, its contract and the app's server-only client, copied by `add-worker.ts`                                                                |
| `template/mobile`                                                        | The Expo app added by `add-mobile.ts`                                                                                                               |
| `template/mobile-accounts`                                               | The app's sign-in, when the project has the app and accounts (`scripts/lib/mobile-accounts.ts`)                                                     |
| `template/admin/base`, `template/admin/better-auth`                      | Accounts and the admin panel added by `add-admin.ts`                                                                                                |

Each stack is a fixed list of layers (`layersFor` in `scripts/lib/stacks.ts`), applied in order: a later layer's file replaces an earlier one at the same path. `package.variant.json` files add scripts and dependencies to the `package.json` next to them (and drop the ones under their `remove` key). A layer's `starter.remove.json` lists files from earlier layers to leave out (`"dir/"` drops a folder). Placeholders: `__APP_NAME__`, `__APP_SLUG__`, `__APP_DESCRIPTION__`, `__STACK__` (e.g. `TanStack-on-Bun (docker, sqlite)`), `__TODAY__`.

## Keeping it healthy

```bash
bun run check:variants              # each stack: a throwaway project, all its checks, then each add-on on top
bun run check:variants bun          # one check: cloudflare, bun, cloudflare-all, bun-all
bun run check:variants --nightly    # each stack with every add-on at once
bun run check:variants --skip-e2e   # faster, without browser tests
```

CI runs `cloudflare` and `bun` on every pull request (`.github/workflows/check.yml`, on GitHub-hosted runners), and `cloudflare-all` (mobile + accounts) and `bun-all` (Worker + mobile + accounts) on every push to main and once a day (`nightly.yml`). The names are in `scripts/lib/checks.ts`; the old names still work, with a warning. A full local run is heavy (it builds throwaway projects and runs browser tests); prefer pushing and letting CI run it.

Speed: every project has `bun run bench` (`scripts/bench.ts`, Bun only): tooling times, start to first 200, memory, and requests/s with p50/p99, for two Bun versions or two commits side by side, in alternating rounds, with medians and spreads. Run it on a quiet machine, not in CI: shared runners are too noisy for speed numbers. The **Bun canary** workflow (`.github/workflows/bun-canary.yml`) runs the starter's tests, types and the Bun stack's checks on Bun canary once a week, as an early warning before a Bun release; it blocks nothing.

## License

[MIT](LICENSE) © JGB Solutions. The sign-in, UI and tooling packages come from [`@jgb-solutions/kit`](https://www.npmjs.com/package/@jgb-solutions/kit) and [`@jgb-solutions/admin`](https://www.npmjs.com/package/@jgb-solutions/admin).
