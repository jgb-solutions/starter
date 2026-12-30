import { generateKeyPairSync } from 'node:crypto'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import type { BrowserContext } from '@playwright/test'
import { importJWK, type JWK, SignJWT } from 'jose'
import { BASE_URL } from './env'

/**
 * Cloudflare Access in E2E runs and local development (src/server/auth/cf-access.ts). A throwaway key
 * pair, made on this machine and never committed (.access-test-key.pem): a build made for tests trusts
 * its public half, and tokens are signed with the private one, as Access would.
 */
const E2E_ACCESS = { teamDomain: 'e2e-team.cloudflareaccess.com', aud: 'e2e-access-aud' }
// A .pem name: git ignores it, the image leaves it out and the dev server refuses to serve it.
const KEY_FILE = '.access-test-key.pem'

function privateKey(): JWK {
  if (!existsSync(KEY_FILE)) {
    const { privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 })
    try {
      writeFileSync(KEY_FILE, JSON.stringify(privateKey.export({ format: 'jwk' })), { flag: 'wx', mode: 0o600 })
    } catch {
      // Another process made it first: use that one.
    }
  }
  return JSON.parse(readFileSync(KEY_FILE, 'utf8')) as JWK
}

/** The test server's Access settings. */
export function e2eAccessServerEnv(): Record<string, string> {
  const { kty, n, e } = privateKey()
  return {
    ACCESS_TEST_TEAM_DOMAIN: E2E_ACCESS.teamDomain,
    ACCESS_TEST_AUD: E2E_ACCESS.aud,
    ACCESS_TEST_JWKS: JSON.stringify({ keys: [{ kty, n, e, kid: 'e2e', alg: 'RS256' }] }),
  }
}

/** A token as Access sends it: another `aud` is another application's, `-1h` one that has expired. */
export async function accessToken({ aud = E2E_ACCESS.aud, expiresIn = '12h' } = {}): Promise<string> {
  return new SignJWT({})
    .setProtectedHeader({ alg: 'RS256', kid: 'e2e' })
    .setIssuer(`https://${E2E_ACCESS.teamDomain}`)
    .setAudience(aud)
    .setIssuedAt(expiresIn.startsWith('-') ? '-2h' : undefined)
    .setExpirationTime(expiresIn)
    .sign(await importJWK(privateKey(), 'RS256'))
}

/** The CF_Authorization cookie Access sets after its sign-in: what admin pages and calls carry. */
export async function passAccess(context: BrowserContext) {
  await context.addCookies([{ name: 'CF_Authorization', value: await accessToken(), url: BASE_URL }])
}
