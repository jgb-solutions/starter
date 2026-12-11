import { SITE } from '@__APP_SLUG__/core/site'
import type * as z from 'zod'

/**
 * How a procedure reaches its source (apps/worker/README.md, "Adding a source"): the procedure
 * builds the URL from its checked input, and `fromSource` fetches it the same way every time.
 * - Our own User-Agent naming the site, as sources ask of automated clients (Wikimedia's policy).
 * - Only the headers the procedure gives: no cookie, nothing from the caller's request.
 * - One redirect, same host and https only (some APIs answer 301 to the canonical URL).
 * - An optional Workers rate-limit binding per source, so a runaway job stops here.
 * - The answer checked against the procedure's output schema: an error status becomes the typed
 *   UPSTREAM error (status and Retry-After kept), a 200 in the wrong shape becomes BAD_ANSWER.
 * Nothing is cached or stored here: the app saves what it fetches.
 */

/** Who is calling: the site's name and address (SITE in packages/core). */
export const USER_AGENT = `${SITE.name.replace(/[^A-Za-z0-9.-]+/g, '') || 'App'}/1.0 (+${SITE.url})`

/** A Workers rate-limit binding (`bindings.rateLimit()` in cloudflare.config.ts). */
export type RateLimit = { limit(options: { key: string }): Promise<{ success: boolean }> }

export type Fetcher = (url: URL, init: RequestInit) => Promise<Response>

type Failure = { status: number; retryAfter: string | null }

/** The two typed errors every procedure has (packages/core/src/worker/contract.ts). */
export type SourceErrors = {
  UPSTREAM: (options: { data: Failure }) => Error
  BAD_ANSWER: (options: { data: { issues: string } }) => Error
}

export type SourceRequest = {
  url: URL
  /** Defaults to JSON. */
  accept?: string
  /** A source's own key or token, e.g. { authorization: `Bearer ${env.SOURCE_TOKEN}` }: sent to this source only. */
  headers?: Record<string, string>
  /** This source's rate limit, if it has one. */
  limit?: RateLimit
}

/** Fetches one source call and returns its JSON answer, checked against `schema`. */
export async function fromSource<S extends z.ZodType>(
  fetcher: Fetcher,
  errors: SourceErrors,
  request: SourceRequest,
  schema: S,
): Promise<z.output<S>> {
  const { url } = request
  if (url.protocol !== 'https:') throw new Error(`Sources are called over https only, not ${url.protocol}`)
  if (request.limit && !(await request.limit.limit({ key: url.host })).success)
    throw errors.UPSTREAM({ data: { status: 429, retryAfter: '10' } })

  const headers = new Headers({ ...request.headers, accept: request.accept ?? 'application/json', 'user-agent': USER_AGENT })
  let response = await fetcher(url, { headers, redirect: 'manual' })
  const location = response.status >= 300 && response.status < 400 ? response.headers.get('location') : null
  const next = location ? new URL(location, url) : null
  if (next && next.protocol === 'https:' && next.host === url.host) response = await fetcher(next, { headers, redirect: 'manual' })

  if (!response.ok) throw errors.UPSTREAM({ data: { status: response.status, retryAfter: response.headers.get('retry-after') } })
  let json: unknown
  try {
    json = await response.json()
  } catch {
    throw errors.BAD_ANSWER({ data: { issues: 'not JSON' } })
  }
  const parsed = schema.safeParse(json)
  if (!parsed.success) throw errors.BAD_ANSWER({ data: { issues: parsed.error.message.slice(0, 500) } })
  return parsed.data
}
