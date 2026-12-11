// Bun's full types: this site runs on Bun in dev and in production, so server code
// may use Bun's APIs (`Bun.file`, `Bun.password`, `bun:sqlite`…). Keep them out of browser code, and out of
// packages/core, which the mobile app shares (its own bun-test.d.ts types `bun:test` only).
/// <reference types="bun-types" />
