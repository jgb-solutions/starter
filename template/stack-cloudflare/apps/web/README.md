# Website: Cloudflare Workers

TanStack Start on **Cloudflare Workers**, with no database. When the project needs one, ask the starter for its database layer (D1) rather than adding one by hand.

## Local development

`bun run dev` starts `cf dev` (Vite with the Workers runtime, workerd), so local behaves like production. The Worker and its bindings are declared in `cloudflare.config.ts`; after changing it, `bun run cf-typegen` refreshes their types in `.cloudflare/types` (typecheck runs it too). cf and Vite run on Node 26 (`.nvmrc`); see `docs/CLOUDFLARE.md`, "Why cf runs on Node".

## Deploy

Before the first deploy, read `docs/CLOUDFLARE.md`: plan limits, custom domains and DNS, backups.


1. `bunx cf auth login`
2. Deploy from GitHub with **Workers Builds** (the Worker → Settings → Builds → Connect): root directory `/`, build command `bun run build --filter=./apps/web`, deploy command `cd apps/web && bunx cf deploy --prebuilt`, non-production branches `cd apps/web && bunx cf previews deploy`, and the build variable `NODE_VERSION` = `26`. From then on, merging to `main` deploys; `bun run deploy` is only for the very first deploy or an emergency.
3. Optional: error reports (`SENTRY_DSN` and the `ERRORS_ACCESS_*` Worker secrets, see `docs/ERRORS.md`), and at build time `VITE_SENTRY_DSN` and `VITE_CF_ANALYTICS_TOKEN` (see `.env.example`).

## Health check

`GET /api/health` answers `{ "ok": true }` (200) when the app and its database (if it has one) answer, and 503 otherwise. Uptime checks use it. It never describes the infrastructure to the public. With the header `x-health-token: <HEALTH_TOKEN>` it adds every dependency it checked, timed (the database), whether the site is `degraded` (an optional one is down, still 200) and the release (the Worker version's id). The detail is kept 10 seconds. Set `HEALTH_TOKEN` as a Worker secret in the dashboard (Settings → Variables and Secrets; a long random value, shared with Admin); without it, the detail stays off. Code: `src/server/health.ts`.

## Server rendering

Every page is server-rendered (SSR) or prerendered, which search engines and link previews need. SPA mode left the starter (2026-11-22): keep pages rendered on the server.

## Costs

Workers Paid is $5/month per account and includes 10 million requests and 30 million CPU milliseconds a month. Check Cloudflare's pricing pages before launch.
