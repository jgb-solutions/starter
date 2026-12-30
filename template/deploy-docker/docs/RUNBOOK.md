# Runbook

## Deploy

Merge to `main`. CI checks, builds the image, moves `:latest` and calls Dokploy. Never deploy by hand. Setup: `apps/web/README.md`, "Deploy".

## Verify

The `deploy` job is green only when `/api/health` answers the new commit and the home page, one inner page, a missing page (404) and the sitemap answer as they should. Red means **not done**: read the step's log. By hand, in `apps/web`:

```bash
EXPECTED_COMMIT=$(git rev-parse origin/main) bun scripts/verify-deploy.ts
```

A docs-only merge deploys nothing, so the live commit stays the one before. Also run `bun run seo:live`.

## Roll back

GitHub → Actions → **Rollback** → Run workflow (on `main`), or `gh workflow run rollback.yml`. Leave _commit_ empty for the previous live release, or type one. It never rebuilds: it puts back an image that was verified live (`:live-<sha>`), then verifies it the same way.

- **It can't undo the database.** Migrations stay applied and the older build runs on the newer schema. That is safe only because migrations only add (below). Data the newer build wrote stays too.
- **It doesn't change `main`.** The next merge deploys `main` again, the bad change included. Merge only the revert or the fix. CI refuses to deploy the commit you left; don't re-run older deploy jobs either.
- It moves the website only: a Worker (`apps/worker`) stays as it is (roll it back in Cloudflare).
- Only releases deployed by a CI with this check can be chosen. For an older one, set the image tag in Dokploy by hand.
- A new version that never turns healthy is rolled back by Dokploy itself; the deploy job then fails. The button is for a version that is healthy but wrong.

**Migrations only add.** (A new unique index or trigger can also break older code: check for those yourself.) Removing or renaming a table, column or index comes in a later release than the one whose code stopped using it. CI fails on a `DROP` or `RENAME`; to allow one on purpose, put `-- destructive-allowed: <why it is safe>` on its own line in that migration. After that release, don't roll back to one that still used what was removed.

## Stop a job

Set `JOBS=off` in the Application's Environment and Deploy: every scheduled job stays off, and a job in flight gets a few seconds to finish. Remove it to start them again. To stop one job for good, remove it from `JOBS` in `src/server.ts` and merge.

## Restore the database (projects with SQLite)

It loses everything written after the chosen time: decide that first.

1. Restore into an empty folder on the server, never over the live file (add `-timestamp 2026-01-31T12:00:00Z` for an earlier moment):

   ```bash
   docker run --rm --env-file .env -v /tmp/restore:/data -v ./deploy/litestream.yml:/etc/litestream.yml:ro litestream/litestream:0.5.17 restore -config /etc/litestream.yml /data/app.sqlite
   ```

2. Check it: `sqlite3 /tmp/restore/app.sqlite 'PRAGMA quick_check'`, and count the rows of a main table.
3. Stop the web app and Litestream in Dokploy.
4. Move `app.sqlite`, `app.sqlite-wal` and `app.sqlite-shm` in `/srv/apps/__APP_SLUG__/data` aside (keep them), copy the restored file in, and give it to uid 1000.
5. Start both, then verify.
