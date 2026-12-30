# Error reports

Errors from the browser and the server go to an error tracker you host, such as **Bugsink** (self-hosted, speaks the Sentry protocol, so the stock Sentry SDK sends to it). Put its dashboard behind your own access control (for example Cloudflare Access). It's off until `SENTRY_DSN` is set.

## How a report travels

- **Browser:** the Sentry SDK (`src/lib/sentry-client.ts`, loaded lazily in production) posts to **our own** `/api/errors` (the SDK's `tunnel` option). The route (`src/routes/api/errors.ts` → `packages/core/src/error-tunnel.ts`) checks the envelope is for our project (same key and project id as `SENTRY_DSN`; anything else gets a 400, so it isn't an open proxy), caps its size (256 KB) and forwards it to the tracker. Same origin: no CSP entry, ad blockers don't drop it, and the visitor's IP never reaches the tracker.
- **Server:** the SDK sends straight to `SENTRY_DSN` (`src/instrument.server.ts` on Bun, `src/server.ts` on Workers).
- **Privacy:** the SDK collects nothing about the person (`dataCollection` in each `init`, the v11 replacement for `sendDefaultPii: false`), and `packages/core/src/error-scrub.ts` strips query strings, cookies, headers, console messages and the values of a failed query.
- **What a page hears:** a server function's unexpected error goes to the server's log, and the browser gets one plain sentence (`src/start.ts`). Our own words for bad input and refusals (`src/server/errors.ts`) reach it, and what a function returns on purpose (a sign-in's error code). An error thrown in a loader outside a server function doesn't pass there. So the browser's report of such an error says little: the detail is in the server's log.
- **The database:** `getDb()` goes through `withoutValues` (`@jgb-solutions/kit/db`): a failed query's error has its SQL and the reason, not the values. It relies on Drizzle's insides, and throws when a new Drizzle moves them. In your own log lines, write `forTheLog(error)` (`@jgb-solutions/kit/log`), not the error itself: values of a failed query and the fields on an error stay out, but an ordinary error's message is written as it is.
- **The API:** `src/routes/api/rpc.$.ts` logs its faults with `logFaults`, and `withoutAnswer` keeps an answer that fails its own `.output` check out of the error: it says which procedure and field. A client of the router made on the server (`createRouterClient`) needs `interceptors: [withoutAnswer]` too.

## Setup per app

In Bugsink: **Projects → New project** (one per app), then copy its DSN (`https://<key>@<your-bugsink-host>/<id>`), and under **Alerts** add a messaging service for new issues and regressions.

**TanStack-on-Bun** (Docker, Dokploy's Environment tab): if the tracker sits on a private network next to the app, point the server at its private address; otherwise use the public DSN.

| Setting | Value |
| --- | --- |
| `VITE_SENTRY_DSN` (build time, CI variable) | the DSN as Bugsink shows it |
| `SENTRY_DSN` | the same DSN, or one with the host swapped for the tracker's private address: `https://<key>@<private-host>:<port>/<id>` |

**TanStack-on-Cloudflare** (Worker secrets): Workers can't reach a private network, so they use the tracker's public address. Open only the envelope path (`/api/*/envelope`) there, and require a Cloudflare Access service token for it.

| Setting | Value |
| --- | --- |
| `VITE_SENTRY_DSN` (build time) | the DSN as Bugsink shows it |
| `SENTRY_DSN` | the same DSN (`bunx cf workers secrets update SENTRY_DSN --worker <name>`: it asks for the value and masks it; or the dashboard) |
| `ERRORS_ACCESS_CLIENT_ID`, `ERRORS_ACCESS_CLIENT_SECRET` | the service token (the same command, or the dashboard) |

## Check it works

After the deploy, throw a test error on the live site (or `curl -X POST https://<site>/api/errors` with a test envelope) and see it appear in the tracker. `/api/errors` answers 404 while reporting is off, 400 for an envelope that isn't ours, and the tracker's own status otherwise (429 with `Retry-After` when it's busy; the SDK backs off).
