import { messageOf } from './errors'

/**
 * What /api/health answers (public pages never describe
 * the infrastructure).
 * - Everyone: `{ ok, commit }`. `ok` is from the required probes alone (the database), 503 when one
 *   fails: uptime checks and the container's HEALTHCHECK read it. `commit` is the commit the running
 *   build was made from (null when unknown): a deploy or rollback is done only when it answers the
 *   expected one (scripts/verify-deploy.ts).
 * - With `x-health-token: <HEALTH_TOKEN>` (a monitoring dashboard): every probe in
 *   parallel, each within TIMEOUT_MS and timed, plus the release. An optional probe failing (Dragonfly,
 *   search) makes the site slower, not broken: `degraded`, still 200. The detail is kept
 *   DETAIL_CACHE_MS, so a burst of checks costs one round of probes.
 */
export const TIMEOUT_MS = 1000
export const DETAIL_CACHE_MS = 10_000

export type Probe = () => Promise<unknown>
export type Check = { ok: boolean; ms: number; error?: string }
export type Health = { ok: boolean; degraded: boolean; version: string | null; checks: Record<string, Check> }

async function timed(probe: Probe, timeoutMs: number): Promise<Check> {
  const started = performance.now()
  let timer: ReturnType<typeof setTimeout> | undefined
  try {
    await Promise.race([
      probe(),
      new Promise((_, reject) => {
        timer = setTimeout(() => reject(new Error('timed out')), timeoutMs)
      }),
    ])
    return { ok: true, ms: Math.round(performance.now() - started) }
  } catch (error) {
    return {
      ok: false,
      ms: Math.round(performance.now() - started),
      error: error instanceof Error ? messageOf(error).slice(0, 120) : 'failed',
    }
  } finally {
    clearTimeout(timer)
  }
}

/** Runs the probes in parallel. Any `required` one failing makes the answer not ok. */
export async function checkHealth(
  probes: Record<string, Probe>,
  required: readonly string[],
  { timeoutMs = TIMEOUT_MS, version = null as string | null } = {},
): Promise<Health> {
  const entries = await Promise.all(Object.entries(probes).map(async ([name, probe]) => [name, await timed(probe, timeoutMs)] as const))
  const checks = Object.fromEntries(entries)
  const ok = required.every((name) => checks[name]?.ok)
  const degraded = ok && entries.some(([, check]) => !check.ok)
  return { ok, degraded, version, checks }
}

/** Whether `given` is the token, in constant time (both are hashed first, so lengths don't leak). */
export async function sameToken(given: string, expected: string): Promise<boolean> {
  const encoder = new TextEncoder()
  const [a, b] = await Promise.all([
    crypto.subtle.digest('SHA-256', encoder.encode(given)),
    crypto.subtle.digest('SHA-256', encoder.encode(expected)),
  ])
  const x = new Uint8Array(a)
  const y = new Uint8Array(b)
  let diff = 0
  for (let i = 0; i < x.length; i++) diff |= (x[i] ?? 0) ^ (y[i] ?? 0)
  return diff === 0
}

/** Whether a request carries the health token. Without HEALTH_TOKEN set, nobody does. */
export async function hasHealthToken(request: Request, token: string | undefined): Promise<boolean> {
  const given = request.headers.get('x-health-token')
  return Boolean(token && given && (await sameToken(given, token)))
}

const NO_STORE = { 'cache-control': 'no-store' }

type Setup = {
  probes: Record<string, Probe>
  required: readonly string[]
  token: string | undefined
  version: string | null
  commit?: string | null
  now?: () => number
}

/** The /api/health handler: public `{ ok, commit }`, or also the detail for the token. */
export function healthHandler({ probes, required, token, version, commit = null, now = Date.now }: Setup) {
  let detail: { at: number; health: Promise<Health> } | undefined
  return async (request: Request): Promise<Response> => {
    if (await hasHealthToken(request, token)) {
      if (!detail || now() - detail.at > DETAIL_CACHE_MS) detail = { at: now(), health: checkHealth(probes, required, { version }) }
      const health = await detail.health
      return Response.json({ ...health, commit }, { status: health.ok ? 200 : 503, headers: NO_STORE })
    }
    const publicProbes = Object.fromEntries(Object.entries(probes).filter(([name]) => required.includes(name)))
    const { ok } = await checkHealth(publicProbes, required)
    return Response.json({ ok, commit }, { status: ok ? 200 : 503, headers: NO_STORE })
  }
}
