# How CI runs

Every job in `.github/workflows/ci.yml` runs on GitHub's hosted runners (`ubuntu-latest`). Public repositories get them free, without limit. Private repositories share the account's monthly included minutes (see GitHub's billing page).

Public repositories should keep GitHub's hosted runners: a pull request from anyone runs your workflow, so never attach your own machines as runners to a public repository.

## What makes it work on any runner

- `setup-bun` installs Bun; nothing assumes what the runner image has.
- Browsers come from `.github/actions/playwright`: the Playwright browsers are cached (`~/.cache/ms-playwright`, keyed on `runner.os`, `runner.environment` and the Playwright version). On GitHub's runners it also installs the browsers' system libraries, from a cache of apt's downloads keyed on the runner image. Without that cache the Ubuntu mirror once took 18 minutes to send them.
- Draft pull requests skip `check` and `e2e`; marking the PR ready runs them.

## Fast pipelines

- `check`, `e2e` and (TanStack-on-Bun) `image` start together. `image` pushes only `:<sha>`; the `deploy` job `needs` every test job and the image, then points `:latest` at that image (`docker buildx imagetools create`, no rebuild) and calls Dokploy's hook. A red test never moves `:latest` and never deploys. The job then waits until the live site answers as the new commit and its pages load (`apps/web/scripts/verify-deploy.ts`), and tags the image `:live-<sha>` for the Rollback workflow. On pull requests `deploy` is a dry run, so the job graph shows the gate.
- TanStack-on-Cloudflare: Workers Builds deploys, and `.github/workflows/verify.yml` runs the same check (on once `VERIFY_DEPLOY` is `true`).
- The Worker's deploy job (add-worker) needs `check` and `e2e` too.
- The image's layers are cached on Docker Hub (`:buildcache`, `mode=max`); pull requests log in to read it. Bun's download cache is a BuildKit cache mount in the Dockerfile.
- Playwright runs one worker per core in CI (`workers: '100%'`).

## Build once, reuse until the inputs change

Any step that is slow and whose inputs rarely change is built **once per hash of its inputs** and reused. Examples: a Rust or other native module, installs, Playwright browsers, generated images or data. A run that finds the hash already built skips the step. Change an input and the hash changes, so the step runs once, and later runs reuse that result.

- **Hash only the real inputs.** For a Rust crate, that's `Cargo.lock`, its `Cargo.toml`, its `src/` and the toolchain version (`rust-toolchain.toml`). For installs, it's the lockfile. For browsers, it's the Playwright version. If unrelated files are in the key, the step rebuilds on every run. If an input is missing, an old result gets reused after that input changes.
- **Add the platform to the key:** `runner.os`, `runner.arch`, and the target triple for native code. A `.node` file built for arm64 doesn't load on x64.
- **Already in the template:** Playwright browsers and their OS packages (`.github/actions/playwright`), Bun's install cache, and the Docker image's layers (`:buildcache` on Docker Hub, plus a BuildKit cache mount for Bun's downloads).

### A file CI builds (a native module, generated assets): `actions/cache` keyed on its inputs

```yaml
# Build the Rust core only when its inputs change. Every other run restores the built file in seconds.
- id: native
  uses: actions/cache@v4
  with:
    path: crates/core/dist # what the build writes (the .node or .wasm file)
    key: native-${{ runner.os }}-${{ runner.arch }}-${{ hashFiles('rust-toolchain.toml', 'Cargo.lock', 'crates/core/Cargo.toml', 'crates/core/src/**') }}
- if: steps.native.outputs.cache-hit != 'true'
  run: bun run --cwd crates/core build # cargo / napi build, only on a miss
```

Don't use `restore-keys` here: a partial match would restore a stale build and still skip the step. The Actions cache is per repository and drops entries not used for 7 days. For an output several repos share, or one that must last, publish it as a release asset or an image tagged with the hash (next pattern).

### Something Docker builds: an image tagged with its inputs' hash, built only when missing

For a toolchain or native layer the app's image starts from (a Rust build, system packages):

```yaml
- id: base
  run: |
    hash=$(cat docker/base.Dockerfile Cargo.lock crates/core/Cargo.toml $(git ls-files crates/core/src) | sha256sum | cut -c1-16)
    echo "image=${{ vars.DOCKERHUB_USERNAME }}/<app>-base:$hash" >> "$GITHUB_OUTPUT"
    if docker manifest inspect "${{ vars.DOCKERHUB_USERNAME }}/<app>-base:$hash" >/dev/null 2>&1; then
      echo "exists=true" >> "$GITHUB_OUTPUT"
    fi
- if: steps.base.outputs.exists != 'true'
  uses: docker/build-push-action@v6
  with:
    file: docker/base.Dockerfile
    push: true
    tags: ${{ steps.base.outputs.image }}
# The app's Dockerfile starts with `ARG BASE` / `FROM ${BASE} AS build`; pass it with build-args: BASE=${{ steps.base.outputs.image }}
```

The app's own build then pulls the ready-made base. If that base is missing, CI builds it once and pushes it. Everything else in the app's image already reuses unchanged layers from the registry's build cache (`cache-from`/`cache-to` with `mode=max`, as the `image` job does). Order the Dockerfile so that slow, rarely changing steps come before `COPY . .`.

### On your own machine

Same rule: keep generated output out of git and rebuild it only when its inputs changed. A script can store the inputs' hash next to the output (`dist/.inputs-hash`), compare it on each run, and skip the build when it matches.
