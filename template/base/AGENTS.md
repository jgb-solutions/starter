# __APP_NAME__: project rules

__APP_DESCRIPTION__

Created from [jgb-solutions/starter](https://github.com/jgb-solutions/starter), stack `__STACK__` (see `.starter.json`). How this stack runs, deploys and stores data: `apps/web/README.md`.

**Read `docs/LESSONS.md` before building** (and `docs/CLOUDFLARE.md` on TanStack-on-Cloudflare): what earlier projects learned the hard way, from bundle size to DNS. When this project teaches something new, add it to the starter's copy.

## Architecture picture

`architecture/` holds a one-page picture of how this repo works, shown in the README. It starts as a placeholder: **redraw it from the repo's real files before the first launch** (hosting or the deploy path, data stores, services, outside sources, scheduled jobs, how this repo connects to other apps). After that, any change to the architecture updates the SVG and re-renders the PNG **in the same PR** (steps in `architecture/README.md`).

## AI skills

`.claude/skills` holds official skills for the stack, as plain Markdown folders any tool can read (start at `SKILL.md`): oRPC v2 (`orpc`, `orpc-contract`), TanStack Router and Start (`tanstack-*`, synced from the installed packages by `bun scripts/sync-skills.ts` after every install), React (`vercel-react-best-practices`), web performance, the web platform (`modern-web-guidance`: Chrome's guides as plain files; read the matching guide before building a dialog, menu, table, form or animation, and follow that skill's "Our rules win" list), visual design (`frontend-design`, Anthropic's official skill), a UI review pass (`web-design-guidelines`, Vercel's rules, bundled), shadcn's rules for forms, composition, icons and semantic colours (`shadcn`: guidance only, the project ships no component library; the starter removed the command it ran on every load), SQLite, D1 and Drizzle (`sqlite-d1`, the starter's own skill: read it before any query, schema, index or migration change), plus Cloudflare or Expo skills depending on the stack and whether the app exists. Read the official docs or skill of each library first, with whatever tool you have; when a skill and the library's current docs disagree, follow the docs. Never edit the vendored skills by hand: update them from the starter.

**Docs, skills and a security review for every feature.** Before building a feature, read the official skill of every library or framework it touches and that library's current official docs (the docs win when they disagree); name what you read in the PR. Before calling it ready, review the diff for security (with a security review tool if you have one, or a separate reviewer): auth and access checks, input validation, SQL and HTML injection, open redirects, SSRF, secrets, CSP and headers, rate limits, private data in logs, and `bun audit`. Fix what it finds, or list it in the PR.

## The quality bar

Every page must look, read and work like a professional product, on desktop and phone, before it ships. "It works" is not done. Read the `frontend-design` skill before designing or reshaping any page: give each product its own visual identity from its subject, not template defaults, and check the result in screenshots.

**Beautiful, for the platform it runs on.** Before any UI work:

1. **Read the platform's design skills.** Web: `frontend-design`, plus the framework's UI guidance (`vercel-react-best-practices`, and the `tanstack-*` skills for routes and loading states). Mobile (`apps/mobile`): `expo-native-ui`, `expo-ui` (real SwiftUI and Jetpack Compose controls), `expo-design-system` (the app's tokens, and the named anti-patterns of generated apps) and `vercel-react-native-skills`, and follow Material 3 (m3.material.io) on Android and Apple's Human Interface Guidelines on iOS: native navigation, controls, type and touch sizes, not a web page in an app.
2. **Look at Dribbble** (dribbble.com) for 2 or 3 references for that screen and platform: layout, type, colour, motion. Take ideas, never a copy: the product keeps its own identity.
3. **Name them in the pull request**: the links to the references and what each one gave the design, next to the desktop and phone screenshots (or the device screenshots for the app).

## Server side: one logic layer, two doors

**Which rule decides for a new app.** The framework's own calls (TanStack Start server functions, SvelteKit load functions) build public pages. A website with one phone app needs no separate API: the phone app calls the website's own typed router. An app gets its own API, deployed on its own, only when it has a website and two or more other clients (a phone app and a TV app, for example). Effect is for servers, APIs and backends, with its typed client for phone, TV and server-to-server callers; it isn't for tiny apps.

**What the template ships today** is described below: server functions plus an oRPC v2 router at `/api/rpc`, and no Effect. That is the right setup for a website, with or without one phone app.

Every project is a monorepo that may get a mobile app (`apps/mobile`, Expo), so the server is built for both from day one:

- **Logic lives in services** (`apps/web/src/server/services/<feature>.ts`): plain functions that take their dependencies (the database, when there is one) and input, and return data. No request or framework code in them.
- **Door 1, the website:** server functions (`apps/web/src/server/<feature>.ts`, `createServerFn`) that only call the service. Pages use these.
- **Door 2, the app:** the **oRPC v2** router (`apps/web/src/server/rpc/router.ts`, served at `/api/rpc`), implementing the shared contract and only calling services. The mobile app calls it through the typed client. **No untyped calls and no REST endpoints** for your own apps; REST only for a deliberately public API (oRPC can serve that too, via OpenAPI).
- **Shared in `packages/core`:** Zod schemas and types per feature (`<feature>.ts`), the RPC contract (`rpc/contract.ts`, contract-first) and the typed client (`rpc/client.ts`). The app never imports server code.
- New procedure: add it to the contract (always with `.output`), implement it in the router (calling the service), add an E2E test calling it through `createRpcClient`.
- Reads are sent as GET and cached by the CDN: list each read in `packages/core/src/rpc/cache.ts` with its CDN time, and each write (or answer that differs per caller) in `POST_ONLY` in `cache.test.ts`; the test fails until every procedure is in one. A handler can opt an answer out with `context.resHeaders?.set('cache-control', 'no-store')`.
- Every feature a mobile app could need gets both doors and tests for both. Website-only things (admin pages, SEO routes) don't need the RPC router.
- Released app versions keep calling the router, so never remove or change a procedure's input or output in a breaking way; add new procedures instead.
- Before building something that affects the API (sign-in, user data, payments, push notifications, rate limits), ask the user how they want it to work.

## Admin pages

- Admin pages run in the browser only: no server rendering.
- **An admin has one lock, never two.** An app with its own accounts opens its admin by the admin role alone, read fresh from the database on the server at every admin call (no Cloudflare Access); an app without accounts, or used only by its owner, uses Cloudflare Access alone, checked by the server.
- Public pages never download admin files; CI checks this by source module.
- All admin calls live under one address prefix, with a test that says so.
- In route files, import the API client inside loaders, never at the top.
- Fetch with `redirect: 'manual'`, so an ended session isn't mistaken for no connection.
- Decide "is this a test build" at build time, never from a setting.
- **App without accounts:** put a Cloudflare Access application in front of the admin paths, and check its token on every admin call with `verifyAccess` from `@jgb-solutions/kit/access` (add `jose`; team domain and audience from secrets, refuse when either is missing). Access only gates page loads, not the calls behind them, so the server check is the lock.

The accounts add-on's panel is the example (`docs/ADMIN.md`). Its calls are the framework's server functions, so their address prefix is the framework's own, shared with public calls: the role is checked in each function, not by address.

## Languages (every page, every app)

Every app speaks **English, French and Spanish** listed once in `packages/core/src/locales.ts`. How it works and how to add text or pages: `docs/I18N.md`.

- Interface text never sits in a component: it's a key in `packages/core/src/messages/en.ts`, with the same key in `fr.ts` and `es.ts` in the same change (a missing key is a type error). Components use `useT()`; route heads use `i18nOf(match.context.i18n)` (the context holds plain data only: a function can't travel from the server to the browser).
- Pages live in `apps/web/src/routes/{-$locale}/` (English unprefixed, then `/fr`, `/es`); links keep the language with `params={localeParams(locale)}`. Never redirect on the server: a prefixed address is always honoured, and only unprefixed English pages move, in the browser, to the saved or browser language (`LanguageSwitch`, docs/I18N.md).
- Content (items, articles, user posts) stays in the language it was written in, marked with `lang`.
- Language rules (`localizedPath`, `negotiate`, `LOCALES`…) are imported from `@__APP_SLUG__/core/locales`, never straight from `@jgb-solutions/kit/i18n`, whose lists include every language kit knows.
- Translations are drafted by a model and reviewed by a fluent speaker.

## SEO (every page, from the first build)

Sites must rank well on Google, Bing and the rest, so search basics are part of "done", not a later pass:

- Every page's route sets `head: ({ match }) => seo({ title, description, path, locale, ... })` (`apps/web/src/lib/seo.ts`, with `t` and `locale` from `i18nOf(match.context.i18n)`): its own title (under 65 characters, the site name is appended) and description (70–160 characters, in the words people actually search with), a canonical URL, Open Graph and X tags. Pages that shouldn't be found (404, thank-you pages) pass `noindex: true`.
- **Titles and descriptions that earn the click** (media and content sites: movies, TV, music, podcasts, games, articles). The search and share titles and descriptions (`<title>`, meta description, Open Graph and X) lead with the action people search for and are written to be clicked: **Watch** / **Stream** for movies and shows, **Listen to** / **Stream** for music, **Play** for games, **Read** for articles. Add the words people add to their searches ("free", "online", "full", "official video", "lyrics") whenever the page delivers them: "Watch Dune free online" when a free, legal source exists, and the page shows where (the title needn't name the service). Never promise what the page can't deliver ("watch free" with no free source, "download" for something that isn't legally downloadable): that's misleading content to Google and AdSense, and visitors leave at once. Fall back to what's true ("Watch the Dune trailer"). The page's own `<h1>` stays the plain name.
- One `<h1>` per page that says what the page is about; headings in order below it.
- Structured data with `jsonLd`: `website()` on the home page, `breadcrumbs()` on inner pages, and the matching Schema.org type for the content (Organization or LocalBusiness with address, phone and social profiles; Product; Article; Event…).
- Share images: links shared on WhatsApp and social media must look great. Every main page (and every product or article) gets a designed 1200×630 card from `apps/web/scripts/share-images.ts` (brand colors, logo, real photo, title, domain; under 300 KB), in each language (`public/og/<locale>/`, text from the catalogs), passed to `seo({ image: '/og/{locale}/<file>.jpg' })` (seo() fills in the page's language). Rerun `bun run share-images` after content or translation changes and commit the images.
- Share buttons: every page worth sharing (home, products, articles, galleries, about) shows `<ShareButtons url={absoluteUrl(path)} title=… image=…>` (`src/components/ShareButtons.tsx`: WhatsApp, Facebook, X, Telegram, Pinterest, LinkedIn, email, copy link, the phone's share sheet). Plain links, no third-party scripts.
- `SITE.url` in `packages/core/src/site.ts` is the real production domain before launch; `SITE.shareImage` is the 1200×630 card in each language (`'/og/{locale}/home.jpg'`); `public/robots.txt` points at the sitemap.
- Images: descriptive `alt`, `width` and `height` set, `loading="lazy"` below the fold. Real text in HTML, not in images.
- Add every new page to `apps/web/e2e/pages.ts`: `e2e/seo.spec.ts` checks the tags, h1, unique titles and descriptions, and the sitemap on each one.
- The sitemap gives every URL a `lastmod`: add each page to `SITEMAP_PAGES` in `apps/web/src/lib/sitemap.ts` and bump its date when its content changes; pages built from data use their own updated dates. Set `SITE.xHandle` when the site has an X account.
- After each deploy, run `bun run seo:live` in `apps/web` (the live site's raw HTML, every sitemap page, a real 404).
- After launch: submit the sitemap in Google Search Console and Bing Webmaster Tools.

## Bun: the toolchain everywhere, and the runtime wherever the host runs it

Bun's own tools come first in development. On TanStack-on-Bun the site runs on Bun in production too, so server code may use Bun's APIs. On Cloudflare Workers, which can't run Bun, Bun's runtime APIs (`Bun.serve`, `Bun.file`, `bun:sqlite`, `Bun.$`…) stay out of code that runs on a request.

- **Root scripts use Bun's workspace runner, not Turbo:** `bun run build`, `lint`, `typecheck` and `test` run that script in every workspace that has it (`bun run --workspaces --if-present`, in dependency order, independent ones at once); `dev` and `test:e2e` run in `apps/web` (`bun run --cwd apps/web`).
- **Tools run on Bun:** every command in a package.json script starts with `bun` (`bun --bun eslint .`, `bun --bun vite build`, `bun check`) or `bunx --bun`. The workspace runner reads only the root bunfig, so a workspace's `[run] bun = true` doesn't reach the scripts it starts; that setting in `apps/web/bunfig.toml` (on TanStack-on-Bun) still covers tools those scripts spawn and commands typed in that folder. `bun run check:runtime` (in CI) fails on a script command that would run on Node. Two exceptions run on Node on purpose: Expo, Metro and eas in `apps/mobile` (check:runtime skips workspaces that depend on `expo`), and Cloudflare's `cf` CLI with Vite wherever a workspace uses cf (TanStack-on-Cloudflare's `apps/web`, the Worker's `apps/worker`), because they load `cloudflare.config.ts` through Node's module hooks, which Bun doesn't have yet. Those workspaces have no `[run] bun = true`, run Node 26 from `.nvmrc`, and check:runtime allows a bare `cf` or `vite` there and nothing else.
- **Tests:** `bun test`, importing from `bun:test` (`mock`, `spyOn`, `mock.module`). `apps/web/bunfig.toml` keeps Playwright's specs out. No Vitest.
- **Types:** `bun check` (the same errors as `tsc`, on all cores). `bun-test.d.ts` types `bun:test` only on Cloudflare and in `packages/core` (shared with the mobile app), so `Bun.*` there is a type error; on TanStack-on-Bun, `apps/web` gets Bun's full types.
- **Formatting:** `bun fmt`, reading `.prettierrc` and `.prettierignore`. No Prettier.
- **Unused code:** knip, once from the root (`knip.json` lists the workspaces and understands the catalog).
- **Install:** shared versions in the root `package.json` catalog (`"catalog:"` in each workspace): every package two workspaces use (TypeScript, `bun-types`, Zod, kit, oRPC), except React, which Expo pins itself, and Sentry, whose web packages `add-mobile` pins to the web SDK's version. Upgrades with Bun's own commands: `bun outdated -r` to see what's behind, `bun update -i -r` to pick, `bun why <package>` to see who pulls one in; CI runs `bun dedupe --check` (fix with `bun dedupe`); new versions at once, no `minimumReleaseAge` (roll back a version that breaks); `bun ci` and `bun audit` in CI.
- **Scripts** (`scripts/`, `apps/web/scripts/`) run on Bun, so they use its APIs: `Bun.file`/`Bun.write`, `Bun.$`, `Bun.Glob`, `Bun.YAML`, `bun run --parallel`.
- After each Bun release, read its notes and adopt what fits; check `bun <command> --help` first, since the docs can run ahead of the release.

## Rules

- Shared logic that the mobile app could use goes in `packages/core`, not in `apps/web`.
- No component library: buttons and form controls are small classes of the project's own in `apps/web/src/styles/globals.css`. Add shared styles there.
- Keep what a route's config imports (`loader`, `head`, `validateSearch`) small: it ships to every visitor.
- No Zod in browser code: browser files import Zod-free modules (constant lists, small checks), and routes check URL parameters with plain functions that always return every key. Schemas stay on the server side. The bundle budget (`bun run check:bundle`) and the CSP checks in E2E catch slips.
- Data from outside (APIs, forms, env) is validated with Zod on the server; treat fields as nullable unless you've seen otherwise. Side writes (indexes, counters) never fail a page.
- Never a database row per page view or click: events go to an analytics store and are rolled up into totals.
- Touch targets are at least 24×24 px; every page fits a phone screen; moving content can be paused.
- Every select has the project's own arrow, about 16 px from the right edge and vertically centred, not the browser's.
- Page moves show a thin loading bar, only when the wait is noticeable (`NavigationProgress` does this: keep it).
- A new external origin (API, images, frames, ads) must be added to `apps/web/security-headers.ts` with a comment, or the browser blocks it. Scripts run only with the response's nonce (`docs/CSP.md`): a `<script>` you render takes `nonce={useNonce()}`; never add `'unsafe-eval'` or `https:` to script-src. The E2E tests fail on any violation.
- Error reports go through the app's own `/api/errors` (the Sentry SDK's `tunnel`) to a Sentry-compatible server such as Bugsink, never straight from the browser to a third party: keep `tunnel` in `src/lib/sentry-client.ts` and the collect-nothing `dataCollection` in every `init`. Setup per app: `docs/ERRORS.md`.
- Anything new the site collects, stores or shares goes in the privacy policy (`apps/web/src/routes/privacy.tsx`) in the same change.
- Database changes: edit `apps/web/src/db/schema.ts`, then `bun run db:generate` in `apps/web`. Never edit generated migrations by hand.
- Migrations only add, so a rollback works: remove or rename a table, column or index in a later release than the code that stopped using it. CI fails on a `DROP` or `RENAME`; the one hand edit allowed is the line `-- destructive-allowed: <why it is safe>` in that migration. How to verify, roll back and restore: `docs/RUNBOOK.md`.
- The example feature (`items`), its server functions, RPC procedures and home page are placeholders: replace them with the real thing.

## Workflow

- Work on a branch and ship through a pull request, merged only when every check is green (CI, E2E, the hosting build, GitGuardian). Once deploys come from GitHub, merging is deploying: never deploy by hand. Commit and push only when asked. Never commit `.env` files or secrets.
- Before calling something done: lint, typecheck, unit tests, `check:unused`, `format:check`, build, `check:bundle` and E2E (`bun run …` from the root), then check the change on the live site after the deploy. `check:bundle` builds the site itself, with production's stand-in settings written in its script: any budget number in a PR or a message comes from that command, never from another build.
- Don't repeat work that hasn't changed: a slow step whose inputs rarely change (a Rust or native module, installs, browsers, generated assets) is built once per hash of its inputs and reused, in CI and on your machine (`docs/CI.md`, "Build once, reuse until the inputs change").
- Mobile app: not set up. When it's asked for, add it with the starter's `scripts/add-mobile.ts` rather than by hand.
- Accounts and admin panel: not set up. When they're asked for, add them with the starter's `scripts/add-admin.ts` rather than by hand.
