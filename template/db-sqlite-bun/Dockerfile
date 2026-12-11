# The production image for your own server, built by CI (.github/workflows/ci.yml, job "image") and rolled out
# by Dokploy (an Application, apps/web/README.md); the server never builds. Runs `bun .output/server/index.mjs` with the
# SQLite file in /data (a bind mount of /srv/apps/<app>/data); new migrations apply at start.
FROM oven/bun:1.4.5 AS build
WORKDIR /app
COPY package.json bun.lock bunfig.toml ./
COPY apps/web/package.json apps/web/
COPY packages/core/package.json packages/core/
# No install scripts: the root postinstall syncs AI skills for development only. The lockfile and package
# files come before the source, so a change to the code alone reuses this layer (CI keeps it in its registry
# cache); Bun's download cache is a BuildKit cache mount, kept between builds on the same machine.
RUN --mount=type=cache,target=/root/.bun/install/cache \
    BUN_INSTALL_CACHE_DIR=/root/.bun/install/cache bun install --frozen-lockfile --ignore-scripts
COPY . .
# Public, build-time values (import.meta.env), passed by CI from repository variables. Optional:
# without them the analytics beacon and browser error reports stay off.
ARG VITE_CF_ANALYTICS_TOKEN=""
ARG VITE_SENTRY_DSN=""
ENV VITE_CF_ANALYTICS_TOKEN=$VITE_CF_ANALYTICS_TOKEN VITE_SENTRY_DSN=$VITE_SENTRY_DSN
RUN cd apps/web && bun run build

FROM oven/bun:1.4.5-slim
WORKDIR /app
# The commit this image was built from (Sentry's release).
ARG GIT_SHA=""
ENV NODE_ENV=production \
    HOST=0.0.0.0 \
    PORT=3000 \
    DATABASE_PATH=/data/app.sqlite \
    MIGRATIONS_DIR=/app/drizzle \
    ASSETS_ARCHIVE_DIR=/data/assets \
    DEPLOY_STATE_FILE=/data/deploy-state.json \
    ROUTE_CHUNKS_FILE=/app/dist-meta/route-chunks.json \
    GIT_SHA=$GIT_SHA \
    METRICS_PORT=9464
COPY --from=build /app/apps/web/.output ./.output
COPY --from=build /app/apps/web/drizzle ./drizzle
# Which page code each route ships: the purge after a deploy compares it with the last build (src/platform/deploy-purge.ts).
COPY --from=build /app/apps/web/dist-meta ./dist-meta
RUN mkdir -p /data && chown bun:bun /data
USER bun
EXPOSE 3000
# 9464: GET /metrics for vmagent on dokploy-network (src/platform/metrics.ts). No domain points at it.
# While it starts (up to 60 s) it checks every second, so a deploy sees the new container healthy within
# a second of it being ready, not after the first 30 s interval.
# It asks /api/health, which reads the database: a static file would answer even with a broken database.
HEALTHCHECK --interval=30s --timeout=5s --start-period=60s --start-interval=1s \
  CMD bun -e "fetch('http://127.0.0.1:3000/api/health').then(r => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"
CMD ["bun", ".output/server/index.mjs"]
