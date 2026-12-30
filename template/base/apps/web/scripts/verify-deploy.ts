/**
 * A deploy counts as done only when the live site answers as the new build. Waits until
 * /api/health reports the commit, then checks the live pages: home, one inner page from the
 * sitemap, a real 404 and the sitemap itself. Exits 1 with what failed.
 *
 *   EXPECTED_COMMIT=<full sha> bun scripts/verify-deploy.ts
 *
 * SITE_URL checks another host than SITE.url; DEPLOY_WAIT_SECONDS (600) is how long to wait.
 * CI runs it after a deploy and after a rollback, without installing anything: keep this file to
 * relative imports and what Bun and Node have built in.
 */
import { SITE } from '../../../packages/core/src/site'

export type Target = {
  base: string
  commit: string
  waitMs?: number
  intervalMs?: number
  requestMs?: number
  log?: (line: string) => void
}

/** Answers in a row with the new commit: during a rolling update the old copy can still answer. */
const IN_A_ROW = 3
const SMOKE_TRIES = 3

const sleep = (ms: number) => new Promise((done) => setTimeout(done, ms))
const why = (error: unknown) => (error instanceof Error ? error.message : String(error))

/** A GET with a new `?deploy=` each time, so an edge cache in front of the site can't answer with a stored page. */
async function get({ base, commit, requestMs = 15_000 }: Target, path: string) {
  const url = new URL(path, `${base.replace(/\/$/, '')}/`)
  url.searchParams.set('deploy', `${commit.slice(0, 7)}-${Date.now()}`)
  const response = await fetch(url, { signal: AbortSignal.timeout(requestMs) })
  // A redirect to another host (a maintenance or sign-in page) is not this site answering.
  if (new URL(response.url).origin !== url.origin) throw new Error(`redirected to another host`)
  return { status: response.status, text: await response.text() }
}

/** What /api/health says now: the commit when it answers ok, or why it doesn't count. */
async function liveCommit(target: Target): Promise<{ commit?: string; problem?: string }> {
  try {
    const { status, text } = await get(target, '/api/health')
    if (status !== 200) return { problem: `status ${status}` }
    const body: unknown = JSON.parse(text)
    const commit: unknown = body && typeof body === 'object' ? Reflect.get(body, 'commit') : undefined
    return typeof commit === 'string' && commit ? { commit } : { problem: 'no commit in the answer' }
  } catch (error) {
    return { problem: why(error) }
  }
}

export async function waitForCommit(target: Target): Promise<string[]> {
  const { commit, waitMs = 600_000, intervalMs = 5_000, log = () => {} } = target
  const deadline = Date.now() + waitMs
  let inARow = 0
  let last = 'no answer'
  while (Date.now() < deadline) {
    const live = await liveCommit(target)
    inARow = live.commit === commit ? inARow + 1 : 0
    if (inARow >= IN_A_ROW) return []
    const now = live.commit ? `commit ${live.commit.slice(0, 12)}` : (live.problem ?? 'no answer')
    if (now !== last) log(`/api/health: ${now}`)
    last = now
    await sleep(intervalMs)
  }
  return [`/api/health did not settle on ${commit.slice(0, 12)} within ${Math.round(waitMs / 1000)} s (last: ${last})`]
}

async function smokeOnce(target: Target): Promise<string[]> {
  const problems: string[] = []
  const page = async (path: string, expected: number, check?: (text: string) => string | undefined) => {
    try {
      const { status, text } = await get(target, path)
      if (status !== expected) problems.push(`${path}: status ${status}, expected ${expected}`)
      else {
        const problem = check?.(text)
        if (problem) problems.push(`${path}: ${problem}`)
      }
      return text
    } catch (error) {
      problems.push(`${path}: ${why(error)}`)
      return ''
    }
  }
  const heading = (text: string) => (/<h1[\s>]/.test(text) ? undefined : 'no h1')

  const home = await page('/', 200, heading)
  // One script and one stylesheet of the build: HTML alone can look fine while its files are gone.
  for (const kind of ['js', 'css']) {
    const asset = new RegExp(`(?:src|href)="(/assets/[^"?]+\\.${kind})"`).exec(home)?.[1]
    if (asset) await page(asset, 200)
  }
  const sitemap = await page('/sitemap.xml', 200, (text) => (text.includes('<loc>') ? undefined : 'no <loc> entry'))
  // The path only: the sitemap names SITE.url, and SITE_URL may be another host.
  const inner = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)]
    .map((match) => URL.parse(match[1] ?? '')?.pathname)
    .find((path) => path && path !== '/')
  if (inner) await page(inner, 200, heading)
  else if (sitemap) problems.push('/sitemap.xml: no page other than the home page')
  // A real 404, not a 200 "not found" page.
  await page(`/deploy-check-missing-${target.commit.slice(0, 7)}`, 404)
  return problems
}

/** Everything a deploy has to pass. An empty list means it is done. */
export async function verifyDeploy(target: Target): Promise<string[]> {
  const late = await waitForCommit(target)
  if (late.length) return late
  let problems: string[] = []
  for (let attempt = 1; attempt <= SMOKE_TRIES; attempt++) {
    problems = await smokeOnce(target)
    if (!problems.length) break
    if (attempt < SMOKE_TRIES) await sleep(target.intervalMs ?? 5_000)
  }
  return problems
}

if (import.meta.main) {
  const commit = process.env.EXPECTED_COMMIT ?? ''
  const base = process.env.SITE_URL || SITE.url
  const waitMs = Number(process.env.DEPLOY_WAIT_SECONDS || 600) * 1000
  if (!/^[0-9a-f]{40}$/.test(commit)) {
    console.error('Set EXPECTED_COMMIT to the full commit SHA that should be live.')
    process.exit(1)
  }
  if (new URL(base).hostname === 'example.com') {
    console.error('Set SITE.url (packages/core/src/site.ts) to the live address, or SITE_URL.')
    process.exit(1)
  }
  const problems = await verifyDeploy({ base, commit, waitMs, log: (line) => console.log(line) })
  if (problems.length) {
    console.error(`::error::The deploy of ${commit.slice(0, 12)} is NOT done on ${base}`)
    for (const problem of problems) console.error(`  - ${problem}`)
    process.exit(1)
  }
  console.log(`✓ ${base} answers as ${commit.slice(0, 12)}, and its pages load`)
}
