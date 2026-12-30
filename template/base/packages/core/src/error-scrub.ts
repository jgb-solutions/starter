/**
 * Privacy rules for error reports (Sentry), shared by the website (browser and server) and the app.
 * Same as for analytics: no query strings or fragments (they can hold what someone typed into a
 * form), no cookies, no request headers besides the browser name, no timezone or language, no device
 * name, no values of a failed query, no console messages, nothing from admin pages beyond the bare error. Browser reports reach
 * the tracker through our own server (error-tunnel.ts), so it never sees a visitor's IP.
 */

export function stripQuery(url: string): string {
  try {
    const u = new URL(url, 'https://example.com')
    return /^https?:/.test(url) ? u.origin + u.pathname : u.pathname
  } catch {
    return url.split(/[?#]/)[0]
  }
}

type ReportRequest = { url?: string; query_string?: unknown; cookies?: unknown; data?: unknown; headers?: Record<string, string> }

type Exceptions = { values?: { value?: string }[] }

export function scrubEvent<E extends { request?: ReportRequest; contexts?: Record<string, unknown>; exception?: Exceptions }>(event: E): E {
  // A failed query's message can end with the values it was asked with.
  for (const one of event.exception?.values ?? []) if (one.value) one.value = one.value.replace(/\nparams: [^]*$/, '')
  // Timezone, locale and calendar: not needed to fix a bug, and they narrow down who someone is.
  if (event.contexts) delete event.contexts.culture
  // Phones can carry a name their owner chose ("Sam's Pixel"); the model is enough.
  const device = event.contexts?.device
  if (device && typeof device === 'object') delete (device as { name?: unknown }).name
  const req = event.request
  if (req) {
    if (req.url) req.url = stripQuery(req.url)
    delete req.query_string
    delete req.cookies
    delete req.data
    if (req.headers) req.headers = req.headers['user-agent'] ? { 'user-agent': req.headers['user-agent'] } : {}
  }
  return event
}

type Crumb = { category?: string; data?: Record<string, unknown> }

export function scrubBreadcrumb<B extends Crumb>(crumb: B): B | null {
  // Console messages can contain anything (including what was typed), so they are never sent.
  if (crumb.category === 'console') return null
  const data = crumb.data
  if (!data) return crumb
  for (const key of ['url', 'from', 'to'] as const) {
    const v = data[key]
    if (typeof v === 'string') {
      if (/^\/admin(\/|$)/.test(stripQuery(v).replace(/^https?:\/\/[^/]+/, ''))) return null
      data[key] = stripQuery(v)
    }
  }
  return crumb
}
