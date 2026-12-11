# __APP_SLUG__-worker

This Bun app's proxy to Cloudflare: its services, and outside data. The app runs on your own server, so whatever it needs from Cloudflare goes through this Worker, behind one key:

- **Cloudflare's services**, through the Worker's bindings: KV, R2, Queues, AI Gateway, cache purges and the rest, each as typed procedures. KV (`kv.get`, `kv.put`) is the example; each new binding is added when the app needs it.
- **Outside data:** public data never goes out from your server's IP. Every call the app's server, jobs and scripts make to an outside API goes through the Worker and leaves from Cloudflare's addresses.

- **A typed contract, never a pass-through.** It serves the oRPC contract in `packages/core/src/worker/contract.ts` at `/rpc`: one folder per Cloudflare service (`kv/`), and one procedure per source call. Each source procedure builds its URL itself, so the Worker can't be pointed anywhere else. There's no raw pass-through and no host allowlist.
- **Server to server only.** It needs `Authorization: Bearer <WORKER_SECRET>`, compared in constant time before any procedure runs. Callers use the typed client (`apps/web/src/server/worker.ts` in the app, `createWorkerClient` from `packages/core` in scripts). The browser and the mobile app never call it.
- **Per source** (`src/source.ts`, `fromSource`): our own User-Agent, only the headers the procedure gives (a source's key goes to that source only), no cookies, one same-host redirect, an optional rate limit, and the answer checked against the procedure's output. An error status comes back as the typed `UPSTREAM` error (with the status and Retry-After); a 200 in the wrong shape comes back as `BAD_ANSWER`.
- **No caching here:** the app saves what it fetches.
- **Address:** its `workers.dev` URL, `https://__APP_SLUG__-worker.<account>.workers.dev`, never a custom domain (a zone's page-load rate limit would apply to it).

## Setting it up

1. **The secret and the app's settings.** Generate a long random key and put the same value in two places: on the Worker, as the secret `WORKER_SECRET`, and in the app's environment (Dokploy's Environment tab, or your host's equivalent), together with `WORKER_URL`:

   ```bash
   openssl rand -base64 32   # the key; copy it, never commit it
   bunx cf workers secrets update WORKER_SECRET --worker __APP_SLUG__-worker   # asks for the value and masks it
   ```

   Set `WORKER_SECRET` (the same key) and `WORKER_URL` (`https://__APP_SLUG__-worker.<account>.workers.dev`) in the app's environment, then redeploy it.

   In development, put them in `apps/web/.env.local` (a local `bun run dev` here, which runs `cf dev` with the secret in `.dev.vars`, or the deployed Worker).

2. **CI deploys it.** On main, after the checks pass and only when `apps/worker/**` or `packages/core/src/worker/**` changed, the `worker` job in `.github/workflows/ci.yml` runs `cf deploy` (on Node 26: cf loads `cloudflare.config.ts` through Node's module hooks, which Bun doesn't have yet). It skips with a notice until the repo has the secret `CLOUDFLARE_API_TOKEN` (Workers Scripts: Edit) and the variable `CLOUDFLARE_ACCOUNT_ID`. Set both once per repository: `gh secret set CLOUDFLARE_API_TOKEN --repo <owner>/<repo>` (it asks for the token and never prints it) and `gh variable set CLOUDFLARE_ACCOUNT_ID --body <account-id> --repo <owner>/<repo>`. Never deploy by hand.

## Adding a Cloudflare service

1. **The contract:** `packages/core/src/worker/<service>/contract.ts`, procedures on `base` (from `../base`) with strict inputs, added to `workerContract` in `contract.ts`. `kv/contract.ts` is the pattern.
2. **The handlers:** `src/<service>/index.ts`, from `os` (`src/os.ts`), added to the router in `src/index.ts`. Name the binding in `WorkerEnv`, optional, and answer `NOT_SET_UP` while it's missing.
3. **The binding:** in `cloudflare.config.ts`'s `env`, only now that the app uses it (then `bun run cf-typegen` if you want Cloudflare's full types, in `.cloudflare/types`).
4. **Tests:** `src/<service>/index.test.ts`, with an in-memory stand-in for the binding (`src/kv/index.test.ts`).
5. **The caller:** `await workerClient().kv.get({ key })`, handling `NOT_SET_UP` with `safe` and `isDefinedError`.

## Adding a source

1. **The contract** (`packages/core/src/worker/sources/<source>.ts`, added to `workerContract`): a procedure on `base`, named by source and call (`deezer.chart`). The input is a `z.strictObject` with every ID and parameter checked by pattern and bounded (lists capped, e.g. at most 50 IDs). The output is a `z.looseObject` naming the fields the app reads (the rest passes through). Keep the output schemas in an object (`workerOutputs`), so the Worker checks with the same ones.
2. **The handler** (`src/sources/<source>.ts`, added to the router in `src/index.ts`): build the URL from the input (with `URL` and `searchParams`, never by gluing strings), then call `fromSource(context.fetcher, errors, { url, headers, limit }, workerOutputs['deezer.chart'])`. A source's own key is a Worker secret (`bunx cf workers secrets update DEEZER_KEY --worker __APP_SLUG__-worker`), named in `WorkerEnv` and sent in `headers`.
3. **A rate limit** when the source has a published one: a `bindings.rateLimit()` entry in `cloudflare.config.ts`, named in `WorkerEnv`, passed as `limit`. The app's own limits are the real ones; this one stops a runaway.
4. **Tests** (`src/*.test.ts`): the URL each input builds, and a recorded answer passing the output check. Record real answers as fixtures before relying on a new source.
5. **The caller** (`apps/web`): `const worker = workerClient()` and `await worker.deezer.chart({ country: 'US' })`, handling `UPSTREAM` (temporary: retry later, honour Retry-After) and `BAD_ANSWER` (keep the saved data) with `safe` and `isDefinedError`.

Released callers keep calling these procedures: extend inputs and outputs, never change or remove them in one deploy.
