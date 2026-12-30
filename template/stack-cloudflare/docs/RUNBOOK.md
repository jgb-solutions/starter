# Runbook

`cf` commands run in `apps/web`, signed in (`bunx cf auth login`).

## Deploy

Merge to `main`: Workers Builds builds, applies migrations and deploys. Never deploy by hand. Setup: `apps/web/README.md`, "Deploy".

## Verify

The **Verify deploy** workflow is green only when `/api/health` answers the new commit and the home page, one inner page, a missing page (404) and the sitemap answer as they should. Red means **not done**: read its log, then the build's log (Worker → Deployments). Turn it on with the repository variable `VERIFY_DEPLOY` = `true` once Workers Builds is connected. By hand:

```bash
EXPECTED_COMMIT=$(git rev-parse origin/main) bun scripts/verify-deploy.ts
```

Also run `bun run seo:live`.

## Roll back

Cloudflare's own rollback: dashboard → the Worker → **Deployments** → ⋯ on the last good version → **Rollback**. Or:

```bash
bunx cf workers deployments list --worker __APP_SLUG__   # the first one is live
bunx cf workers deployments create --worker __APP_SLUG__ --strategy percentage --versions '[{"version_id":"<good version id>","percentage":100}]'
```

Then check `curl -s <site>/api/health`: `commit` is the older one.

- **It can't undo the database**, or any other binding's data. Migrations stay applied and the older version runs on the newer schema. That is safe only because migrations only add (below).
- **A new Durable Object class or migration** can block a rollback to a version from before it: fix forward.
- **It doesn't change `main`.** The next merge deploys `main` again, the bad change included. Merge only the revert or the fix.

**Migrations only add.** (A new unique index or trigger can also break older code: check for those yourself.) Removing or renaming a table, column or index comes in a later release than the one whose code stopped using it. CI fails on a `DROP` or `RENAME`; to allow one on purpose, put `-- destructive-allowed: <why it is safe>` on its own line in that migration.

## Stop a job

Cron jobs: dashboard → the Worker → **Settings** → **Triggers** → delete the Cron Trigger. The next deploy puts back what `cloudflare.config.ts` lists, so remove it there too and merge. A Queue consumer or a Workflow is stopped from its own page in the dashboard.

## Restore the database (projects with D1)

D1 Time Travel restores to any minute of the last 30 days (7 on the free plan). It overwrites the database, so everything written after that time is lost: decide that first. Note the current bookmark, which undoes the restore:

```bash
bunx cf d1 time-travel get-bookmark <database id>
bunx cf d1 time-travel restore <database id> --timestamp 2026-01-31T12:00:00Z
```

The database id is `D1_ID` in `cloudflare.config.ts`. Then verify.
