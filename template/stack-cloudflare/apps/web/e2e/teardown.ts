import { rmSync } from 'node:fs'

/**
 * After the tests, delete the test build so a later `cf deploy --prebuilt` has nothing to upload
 * instead of shipping it: deploys go through Workers Builds (merging to main), never from a laptop.
 * A leftover test build was deployed by hand and replaced production's API URLs and keys
 * (2026-10-30). The next `bun run build` makes a real one.
 */
export default function teardown() {
  rmSync('dist', { recursive: true, force: true })
  rmSync('.cloudflare/output', { recursive: true, force: true })
}
