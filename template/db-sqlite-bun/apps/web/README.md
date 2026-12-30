# Website: Bun + SQLite on your server

TanStack Start on **Bun**, served by Nitro's `bun` preset in Docker on your own server, deployed through **Dokploy** (or any host that runs a Docker image), with **SQLite** (`bun:sqlite`, Drizzle) and **Dragonfly** for caches and limits. No Cloudflare CLI here.

## Local development

`bun run dev` needs no setup: it reads `.env.development` (public values only), creates `data/app.sqlite` and applies the migrations at start. Secrets (API keys, `SENTRY_DSN`) go in `.env.local`, which git ignores; `.env.example` lists them. Without a local Dragonfly or Redis the site works, only without caches and rate limits; to run one: `docker run -p 6379:6379 docker.dragonflydb.io/dragonflydb/dragonfly`.

`bun run build` then `bun run start` runs the production build locally on port 3000.

## Database

- Schema: `src/db/schema.ts`. After a change: `bun run db:generate`. The server applies new migrations when it starts (`MIGRATIONS_DIR`, `/app/drizzle` in the image).
- One SQLite file with WAL: pages read while a job writes, but there's one writer at a time. Put several writes in one `db.transaction`, keep jobs paced, and never write a row per page view.
- Every query on a request path is answered from an index: check it with `EXPLAIN QUERY PLAN` in a unit test (`src/db/index.test.ts` shows how).

## Deploy (CI → Docker Hub → Dokploy)

The server never builds. On every push to main, CI runs the checks and E2E, builds the `Dockerfile`, pushes `<user>/__APP_SLUG__:<full sha>` and `:latest` to Docker Hub, and calls Dokploy's deploy hook.

Dokploy rolls the new image out **start-first**:
1. The new container starts and turns healthy (the image's HEALTHCHECK asks `/api/health`, which reads the database and so also proves the migrations ran).
2. It takes the traffic.
3. Only then does the old container stop. It serves 5 s more, drains and exits 0 (`src/platform/shutdown.ts`).

A new container that never turns healthy is rolled back, and the old one keeps serving.

One-time setup:

1. **GitHub:** the repository variable `DOCKERHUB_USERNAME`, the secrets `DOCKERHUB_TOKEN` and `DOKPLOY_DEPLOY_HOOK_URL`. Until they're set, the image job is skipped.
2. **Dokploy:** an **Application** (not a Compose app) named `__APP_SLUG__-web`, with:
   - **Source:** Docker, image `<user>/__APP_SLUG__:latest`.
   - **Domain:** routed to port 3000.
   - **Mount:** the bind mount `/srv/apps/__APP_SLUG__/data` → `/data`.
   - **Environment:** `REDIS_URL=redis://dragonfly:6379/<db>` (this app's own database on a Dragonfly or Redis the Application can reach), `HEALTH_TOKEN`, and the secrets from `.env.example`.
   - **Advanced → Swarm settings:** the values below.
     - Update Config: `{"Parallelism":1,"Delay":0,"FailureAction":"rollback","Monitor":30000000000,"Order":"start-first"}`.
     - Rollback Config: `{"Parallelism":1,"Order":"start-first"}`.
     - Stop grace period: `25000000000` (25 s; the app is gone within 12 s).
     - Networks: `[{"Target":"dokploy-network"}]`, plus the network of your Dragonfly.
     - Restart policy: `{"Condition":"any","Delay":5000000000}`.
     - Health check: left empty, so the image's HEALTHCHECK is used.
     - Replicas: 1.
   - **Deploy hook:** its URL is GitHub's `DOKPLOY_DEPLOY_HOOK_URL`.
3. **Litestream:** its own small Dokploy Compose app from `deploy/litestream.compose.yml`, on the same data folder, with Litestream's keys in its Environment tab (`LITESTREAM_ACCESS_KEY_ID`, `LITESTREAM_SECRET_ACCESS_KEY`, `LITESTREAM_ENDPOINT`, `LITESTREAM_REGION`, `LITESTREAM_BUCKET`). It runs apart from the web app because a rolling deploy runs two web containers for a few seconds, and two replicators on one file would fight.
4. **On the server:** `/srv/apps/__APP_SLUG__/data`, owned by uid 1000 (the image's `bun` user).

A deploy runs only from main's latest CI run.

**A deploy is done** only when the `deploy` job has seen the live `/api/health` answer the new commit and the home page, an inner page, a 404 and the sitemap answer as they should. Set the repository variable `SITE_URL` to check another address than `SITE.url`; a firewall in front of the site must let GitHub's runners in.

**Roll back:** Actions → **Rollback** (`docs/RUNBOOK.md`: what it can't undo, and the migration rule).

After every deploy, check the live site (`bun run seo:live`).

`docker-compose.yml` runs the same image without Dokploy (locally, or on a standalone server).

## Server metrics

In production the server also listens on **port 9464** (`METRICS_PORT`, set in the image) and answers only `GET /metrics` there, in Prometheus's text format. No domain points at that port, so Traefik and Cloudflare never reach it, and the app's own port never serves the metrics (an E2E test checks it). A Prometheus-compatible scraper (vmagent, Prometheus, Grafana Alloy) on the server can scrape it over `dokploy-network`, and a Grafana dashboard can show it. In dev and E2E it stays off.

What it measures (`src/platform/metrics.ts`, one file with no dependencies, the same in every app):
- **Requests:** counts by route and exact status, response times (`.005` to `10` s) and requests in flight. The route is the route id (`/things/$id`) or the RPC procedure (`rpc:items.list`), never the raw path.
- **Memory:** RSS and heap every 15 s, and the heap growth of 1 request in 20 (approximate).
- **Event-loop lag:** median and p99 over the last minute.
- **SQLite:** every statement's time, by a short SQL label (capped at 500 labels). A statement over 100 ms is logged on one line with its SQL and `EXPLAIN QUERY PLAN`, never its parameters. File and WAL sizes every 5 min. Table sizes (`dbstat`, every 30 min) are opt-in, `instrumentSqlite(…, { tableSizes: true })`, for small databases only: dbstat reads every page on the request thread, a multi-second stall on a GB-sized file.
- **The app's own work**, through the helpers in `src/platform/app-metrics.ts`: `appMetrics.timeUpstream(source, fn)` for calls to outside sources (`countUpstream(source, result)` for one refused before it went out, such as by the app's own budget), `appMetrics.timeJob(job, fn)` (the scheduled jobs already use it) and `appMetrics.countCache(cache, hit)`.
- **`app_info`:** the release (`GIT_SHA`) and Bun's version.

**Turning it on in Dokploy:** nothing to do for a new app, since the image sets `METRICS_PORT=9464`. Don't add a domain or a port mapping for 9464. Add the app's service name (`__APP_SLUG__-web`) to your scraper's targets. Set `METRICS_APP` only if the dashboard should show another name than `__APP_SLUG__`. To turn it off, set `METRICS_PORT` to an empty value.

## Edge cache (Cloudflare)

The rules: pages that don't change are never cleared, rarely changing pages are cached long, and static files are refreshed after every deploy.

- **Pages:** browsers always revalidate (`cache-control: public, max-age=0, must-revalidate`); Cloudflare keeps each page for its route's time and serves it stale while it refreshes (`Cloudflare-CDN-Cache-Control`, one line per route in `src/server/cache-policy.ts`; a test fails when a route has none). Every page carries `Cache-Tag: html, route:<id>` (plus `kind:` and `entity:<kind>:<id>` on detail pages).
- **Never cached** (`private, no-store`): pages that differ per person (`NEVER_CACHED` in `src/server/private-pages.ts`: `/admin`, `/account`, `/sign-in`, `/sign-up`, `/forgot-password`, `/reset-password`; add any such route there) and every request from a signed-in visitor (Better Auth's session cookie), since the edge's cache key ignores cookies.
- **After a deploy:** the server purges only `route:<id>` for routes whose page code changed (the build writes `dist-meta/route-chunks.json`; shared code such as React and the router doesn't count), and by URL only the public files (favicon, icons, robots.txt, share images) whose bytes changed. Bump `RENDER_VERSION` in `cache-policy.ts` when a deploy changes what pages say without changing their code: every page is purged once. After a write that changes a page, purge its `entity:<kind>:<id>` with `purge()` (`src/platform/edge-purge.ts`).
- **Hashed files** (`/assets`) are immutable for a year. Each start copies them into the archive on the data volume (`ASSETS_ARCHIVE_DIR`) and the server keeps serving an earlier build's files for 15 days, longer than any page's cache time plus its stale window, so a cached page never points at a missing file.
- **Non-hashed public files** revalidate in browsers (ETag) and stay 30 days at the edge.

One-time setup: in Cloudflare, a Cache Rule for the site's hostname, "Eligible for cache", with Edge TTL "Use cache-control header if present" (so `Cloudflare-CDN-Cache-Control` decides), excluding `/api/*`; and a token allowed only "Zone → Cache Purge" on the zone, set as `CLOUDFLARE_PURGE_TOKEN` with `CLOUDFLARE_ZONE_ID` in Dokploy. Without them nothing is purged and pages expire on their TTL.

## Backups (Litestream)

Litestream streams the SQLite file to S3-compatible storage every 10 seconds and keeps 7 days (`deploy/litestream.yml`). Restore drill, before launch and every few months:

```bash
docker run --rm --env-file .env -v /tmp/restore:/data -v ./deploy/litestream.yml:/etc/litestream.yml:ro litestream/litestream:0.5.17 restore -config /etc/litestream.yml /data/app.sqlite
```

Then open the restored file with `sqlite3` and count the rows of a main table.

## Third-party data

Public data from other services never goes out from the server's IP. Before the app calls an outside source, add the starter's Worker (`bun scripts/add-worker.ts <folder>` in the starter: the app's typed oRPC proxy to Cloudflare) and send every such call through it. Cloudflare's services (KV, R2, Queues, AI Gateway…) go through it too, through its bindings.

## Dragonfly

Caches, rate limits and queues (`src/platform/redis.ts`) use Dragonfly at `REDIS_URL`. It never evicts and snapshots to disk every 5 minutes, so **every cache key needs a TTL**.

- **On a server with several apps, share one Dragonfly**, one database number per app: the Application joins the Dragonfly's network and sets `REDIS_URL=redis://dragonfly:6379/<db>` with this app's own database number.
- **The local `dragonfly` service** is for development and for a standalone deploy on a server without a shared one.

## The mobile app

When the starter's `add-mobile.ts` adds the Expo app, it calls this site's RPC router at `/api/rpc` through the same typed client: set `EXPO_PUBLIC_API_URL` to the site's production URL in the EAS build profile, and to your computer's address on the local network and the dev server's port while developing (`apps/mobile/.env.example`). Nothing else changes on this stack.

## Server rendering

Every page is server-rendered (SSR) or prerendered, which search engines and link previews need. Keep pages rendered on the server (no SPA mode).

## Costs

A small server is enough; each app adds its memory (limits in `docker-compose.yml`) and its backups' storage.
