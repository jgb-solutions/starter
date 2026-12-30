import { describe, expect, test } from 'bun:test'
import { verifyAccess } from '@jgb-solutions/kit/access'
import { exportJWK, generateKeyPair, SignJWT } from 'jose'
import { accessSettings } from './cf-access'
import { isAdminPath } from './admin-path'

const team = 'unit-team.cloudflareaccess.com'
const { privateKey, publicKey } = await generateKeyPair('RS256')
const env = {
  ACCESS_TEST_TEAM_DOMAIN: team,
  ACCESS_TEST_AUD: 'unit-aud',
  ACCESS_TEST_JWKS: JSON.stringify({ keys: [{ ...(await exportJWK(publicKey)), kid: 'unit', alg: 'RS256' }] }),
}

const token = (aud: string, expiresIn: string) =>
  new SignJWT({})
    .setProtectedHeader({ alg: 'RS256', kid: 'unit' })
    .setIssuer(`https://${team}`)
    .setAudience(aud)
    .setIssuedAt(expiresIn.startsWith('-') ? '-2h' : undefined)
    .setExpirationTime(expiresIn)
    .sign(privateKey)

const check = async (jwt: string | null, settings = accessSettings(env, true)) => {
  const result = await verifyAccess(new Headers(jwt ? { 'cf-access-jwt-assertion': jwt } : {}), settings)
  return result.ok ? 'ok' : result.reason
}

describe('Cloudflare Access', () => {
  test('a good token passes; none, another application’s or an expired one does not', async () => {
    expect(await check(await token('unit-aud', '1h'))).toBe('ok')
    expect(await check(null)).toBe('no-token')
    expect(await check(await token('another-aud', '1h'))).toBe('wrong-audience')
    expect(await check(await token('unit-aud', '-1h'))).toBe('expired')
  })

  test('a missing setting refuses everyone', async () => {
    const jwt = await token('unit-aud', '1h')
    expect(await check(jwt, accessSettings({}, false))).toBe('not-configured')
    expect(await check(jwt, accessSettings({ ACCESS_TEAM_DOMAIN: team }, false))).toBe('not-configured')
    expect(await check(jwt, accessSettings({ ACCESS_AUD: 'unit-aud' }, false))).toBe('not-configured')
  })

  test('a build not made for tests refuses test keys, even beside real settings', async () => {
    const settings = accessSettings({ ...env, ACCESS_TEAM_DOMAIN: team, ACCESS_AUD: 'unit-aud' }, false)
    expect(settings).toBeNull()
    expect(await check(await token('unit-aud', '1h'), settings)).toBe('not-configured')
  })
})

test('every way of writing an admin address is one', () => {
  for (const path of ['/admin', '/ADMIN/users', '/fr/admin', '/Es/Admin', '//admin', '/%61dmin', '/%61dmin/%', '/%61dmin/users/%E0'])
    expect(isAdminPath(path)).toBe(true)
  for (const path of ['/', '/administrators', '/account', '/fr/blog/admin']) expect(isAdminPath(path)).toBe(false)
})
