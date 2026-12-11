// Types for `bun:test` only. Bun's runtime types (`Bun.*`, `bun:sqlite`…) stay out on purpose: Cloudflare Workers
// can't run Bun, and packages/core is shared with the mobile app. (TanStack-on-Bun's apps/web, which runs on Bun, loads them all.)
/// <reference types="bun-types/test" />
