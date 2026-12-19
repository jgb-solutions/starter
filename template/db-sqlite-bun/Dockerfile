# syntax=docker/dockerfile:1
# The production image for your own server, built by CI (.github/workflows/ci.yml, job "image") and rolled out
# by Dokploy (an Application, apps/web/README.md); the server never builds. Runs one executable, /app/server:
# Bun and the server compiled ahead of time to machine code (apps/web/scripts/compile.ts, docs/BUN-COMPILE.md), beside the
# static files and migrations, with the SQLite file in /data (a bind mount of /srv/apps/<app>/data); new
# migrations apply at start.
FROM oven/bun:1.5.0 AS build
WORKDIR /app
COPY package.json bun.lock bunfig.toml ./
# bun patch files (package.json patchedDependencies, patches/README.md), applied by the install below.
COPY patches ./patches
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
# The site (vite build), then the server compiled into apps/web/dist/server by this same Bun: AOT can't
# cross-compile, so it builds on this stage's own architecture (linux x64).
RUN cd apps/web && bun run build && bun run compile
# Share cards' fonts, emoji art and this platform's takumi renderer, for /app/cardy (src/server/share-cards.ts).
RUN cd apps/web && bun scripts/cardy-files.ts /out/cardy
# /data, empty, for the runtime image (it has no shell to make it).
RUN mkdir -p /out/data

# No Bun, shell or package manager: the binary carries its own Bun. Bun's own distroless image uses this
# base (glibc, no OpenSSL: Bun brings its own TLS and root certificates). Pinned by digest; update it with
#   curl -sI -H 'Accept: application/vnd.oci.image.index.v1+json' https://gcr.io/v2/distroless/base-nossl-debian13/manifests/latest
FROM gcr.io/distroless/base-nossl-debian13@sha256:aab9cf53da97798026be648b5437aedac7ea65ef03cdc43b2a5f362e07f4f603 AS runtime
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
    METRICS_PORT=9464 \
    CARDY_DIR=/app/cardy
COPY --link --from=build /app/apps/web/dist/server ./server
# Share cards' files (scripts/cardy-files.ts): the executable has no node_modules to read them from.
COPY --link --from=build /out/cardy ./cardy
# The static files stay files: Nitro serves them from .output/public (src/platform/startup.ts).
COPY --link --from=build /app/apps/web/.output/public ./.output/public
COPY --link --from=build /app/apps/web/drizzle ./drizzle
# Which page code each route ships: the purge after a deploy compares it with the last build (src/platform/deploy-purge.ts).
COPY --link --from=build /app/apps/web/dist-meta ./dist-meta
# UID 1000 is the `bun` user of the oven/bun images that earlier versions ran as: the data volumes it owns stay writable.
COPY --link --from=build --chown=1000:1000 /out/ /
USER 1000:1000
EXPOSE 3000
# 9464: GET /metrics for vmagent on dokploy-network (src/platform/metrics.ts). No domain points at it.
# While it starts (up to 60 s) it checks every second, so a deploy sees the new container healthy within
# a second of it being ready, not after the first 30 s interval.
# The binary checks itself (src/platform/healthcheck.ts): it asks /api/health, which reads the database (a
# static file would answer even with a broken database).
HEALTHCHECK --interval=30s --timeout=5s --start-period=60s --start-interval=1s \
  CMD ["/app/server", "--healthcheck"]
ENTRYPOINT ["/app/server"]
