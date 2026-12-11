/**
 * Where the end-to-end tests reach the production build they start (see playwright.config.ts).
 * Each project gets its own port (picked from its name by scripts/create.ts), so two
 * projects running E2E at the same time don't test each other's servers.
 */
export const E2E_PORT = __E2E_PORT__
export const BASE_URL = `http://127.0.0.1:${E2E_PORT}`
