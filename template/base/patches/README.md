# Patches (bun patch)

Applied by `bun install` from `package.json` → `patchedDependencies`. The Dockerfile copies this folder
before its install (`apps/web/scripts/dockerfile.test.ts` checks it on TanStack-on-Bun). After upgrading a
patched package, re-make its patch (`bun patch <pkg>`, edit, `bun patch --commit`), or drop it if the new
version fixes the issue.

## @tanstack/react-router: keep every `og:locale:alternate`

`HeadContent` keeps one meta tag per `name` or `property` (the deepest route's), so `og:locale:alternate`,
an Open Graph array with one tag per other language, shipped one tag instead of all of them. The patch
exempts `og:locale:alternate` from that dedupe, in `dist/esm` and `dist/cjs` `headContentUtils`. Only that
property: a page's `og:image` must still replace its layout's.

- Tests: `apps/web/src/lib/head-tags.test.tsx` (the rule) and `apps/web/e2e/seo.spec.ts` (the count on
  every localized page). Both fail if an upgrade drops the patch.
- Upstream: no TanStack issue filed yet. Put its URL here once one is open.
