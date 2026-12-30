import { accessTestKeys, accessTestProblems, type AccessSettings, verifyAccess } from '@jgb-solutions/kit/access'

/**
 * The first of the admin panel's two locks: Cloudflare Access, in front of the site (docs/ADMIN.md).
 * Access signs the person in and sends a signed token with every request from their browser. It only
 * gates page loads of /admin, not the server functions behind it, so every admin call checks the token
 * here, and then the account's role (./admin-gate.ts). No settings, no token, a bad signature, the wrong
 * team or application, or an expired token all mean no access.
 */

/**
 * The settings the check runs with: ACCESS_TEAM_DOMAIN and ACCESS_AUD. A build made for tests (the dev
 * server and the E2E build) may trust its own keys (ACCESS_TEST_*). Any other build refuses them: with
 * one set there are no settings, so nobody gets in until it's removed.
 */
export function accessSettings(env: Record<string, string | undefined>, testBuild: boolean): AccessSettings | null {
  if (!testBuild && accessTestProblems(env, { production: true }).length) return null
  const keys = accessTestKeys(env, { enabled: testBuild })
  if (keys) return { teamDomain: env.ACCESS_TEST_TEAM_DOMAIN ?? '', aud: env.ACCESS_TEST_AUD ?? '', keys }
  return { teamDomain: env.ACCESS_TEAM_DOMAIN ?? '', aud: env.ACCESS_AUD ?? '' }
}

/** Whether this request carries a good Access token. Logs why it refused, never the token or who. */
export async function passesAccess(headers: Headers): Promise<boolean> {
  // Written into the code by the build (vite.config.ts, `test-build`): no setting can turn it on.
  const testBuild = Boolean(import.meta.env.TEST_BUILD)
  const result = await verifyAccess(headers, accessSettings(process.env, testBuild))
  if (!result.ok) console.warn(JSON.stringify({ event: 'access-denied', reason: result.reason }))
  return result.ok
}
