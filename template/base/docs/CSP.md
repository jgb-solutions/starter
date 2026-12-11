# Content Security Policy: scripts by nonce

The site's CSP (`apps/web/security-headers.ts`) lets a script run only when it carries this
response's nonce, or when a script that does added it (`'strict-dynamic'`). An injected
`<script>`, an inline event handler or a script from any other host is blocked, even on HTTPS. This
is Google's "strict CSP" ([web.dev/articles/strict-csp](https://web.dev/articles/strict-csp)), the
only kind AdSense supports ([AdSense help](https://support.google.com/adsense/answer/16283098)).

```
script-src 'nonce-<random>' 'strict-dynamic' 'self' https: 'unsafe-inline' <extra hosts>
```

Browsers that know nonces ignore `'self'`, `https:`, `'unsafe-inline'` and host names here: those
are only for browsers too old for CSP level 3. There is no `'unsafe-eval'`.

## How it works

1. The server entry (`src/server.ts`) makes a fresh nonce per response (`newNonce()`), passes it to
   TanStack Start (`handler.fetch(request, { context: { nonce } })`) and to `securityHeaders(EXTRA_CSP, { nonce })`.
2. `src/router.tsx` sets `ssr: { nonce: requestNonce() }`, so `<HeadContent />`, `<Scripts />` and
   the streamed hydration scripts all carry it.
3. A `<script>` a component renders itself takes `nonce={useNonce()}` (`src/lib/csp-nonce.ts`), as
   `VisitorMetrics` does.
4. Scripts our code adds later (AdSense, an embed's loader) need nothing: `'strict-dynamic'` trusts
   them because a nonced script created them. Their **other** requests still need their hosts in
   `connect-src`, `img-src` and `frame-src`.

`e2e/fixtures.ts` fails any test that hits a CSP violation, and `e2e/home.spec.ts` checks that every
script on the page carries the response's nonce and that the nonce changes per response.

**Cached pages:** a page the edge stores keeps the nonce it was rendered with, for every visitor,
until it is refreshed. The nonce then only stops markup injected into *other* responses (reflected
input, a later render), which is what it is for; never put a visitor's own input into a cached page.

## Adopting it in an existing app (one small PR)

For any app made before this change:

1. Copy `apps/web/security-headers.ts` and `src/lib/csp-nonce.ts` from the starter's
   `template/base`, keeping the app's own extra sources.
2. In the server entry, create the nonce per request, pass it to `handler.fetch(request, { context: { nonce } })`
   and build the headers per request with `securityHeaders(EXTRA, { nonce })` (see the starter's
   `template/deploy-docker/apps/web/src/server.ts` or `template/stack-cloudflare/apps/web/src/server.ts`).
3. Add `ssr: { nonce: requestNonce() }` to `createRouter` in `src/router.tsx`.
4. Give every `<script>` the app renders itself `nonce={useNonce()}` (`grep -rn "<script" src`), and
   move inline `onclick=`-style handlers into React handlers.
5. Remove `https:`, `http:`, `'unsafe-eval'` and host lists that only served scripts from the app's
   own script-src; keep each host its other directives need (`connect-src` lists only the APIs the
   browser really calls).
6. Ship it first as `Content-Security-Policy-Report-Only` next to the old policy when the app runs
   ads or third-party widgets: open the main pages with ads on, check the console for reports, then
   switch to enforcing. AdSense lists `'unsafe-eval'` among its sources; add it to that app only if
   the report-only run shows eval violations, and say so in the PR.
7. Copy the E2E nonce test from `e2e/home.spec.ts`; the violation fixture should already be there.
8. After the deploy: load home, a detail page, search and a signed-in page, with the console open,
   on desktop and phone. A blank page or missing ads means a script lost its nonce: roll back first.
