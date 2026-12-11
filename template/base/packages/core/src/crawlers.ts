/**
 * SEO-tool crawlers: they build backlink and keyword databases for SEO products, send no visitors,
 * and search ranking doesn't depend on them. On one app they made about a fifth of all requests,
 * most of them pages no visitor had cached. Blocked on every site.
 *
 * `apps/web/public/robots.txt` disallows each of them (`e2e/home.spec.ts` keeps the two in step). Reuse the
 * list for any server-side handling, such as a 403 or skipping them in analytics.
 *
 * Search engines (Googlebot, Bingbot…), AI search and user-fetch bots, and link previews are not on
 * it and stay allowed.
 */
export const SEO_TOOL_BOTS = [
  'AhrefsBot',
  'AhrefsSiteAudit',
  // Also matches SemrushBot-BA, -SI, -SWA and the other Semrush variants.
  'SemrushBot',
  'SiteAuditBot',
  'MJ12bot',
  'DotBot',
  'BLEXBot',
  'DataForSeoBot',
  'Barkrowler',
  'serpstatbot',
] as const

const SEO_TOOL_LOWERCASE = SEO_TOOL_BOTS.map((name) => name.toLowerCase())

/** Whether a request's User-Agent belongs to an SEO-tool crawler on the list. */
export function isSeoToolBot(userAgent: string | null): boolean {
  if (!userAgent) return false
  const ua = userAgent.toLowerCase()
  return SEO_TOOL_LOWERCASE.some((name) => ua.includes(name))
}

/** Each robots.txt group: its user agents and its rules (`Allow: /`, `Disallow: /`…). */
export function robotsGroups(text: string): { agents: string[]; rules: string[] }[] {
  const groups: { agents: string[]; rules: string[] }[] = []
  let current: { agents: string[]; rules: string[] } | undefined
  for (const raw of text.split('\n')) {
    const line = raw.replace(/#.*/, '').trim()
    const match = /^([a-z-]+)\s*:\s*(.*)$/i.exec(line)
    if (!match) continue
    const [, key = '', value = ''] = match
    if (key.toLowerCase() === 'user-agent') {
      if (!current || current.rules.length > 0) {
        current = { agents: [], rules: [] }
        groups.push(current)
      }
      current.agents.push(value)
    } else if (current && /^(allow|disallow)$/i.test(key)) {
      current.rules.push(`${key}: ${value}`)
    }
  }
  return groups
}

/** The rules robots.txt gives a user agent: its own group, or the `*` group. */
export function robotsRulesFor(text: string, agent: string): string[] {
  const groups = robotsGroups(text)
  const own = groups.find((group) => group.agents.some((name) => name.toLowerCase() === agent.toLowerCase()))
  return (own ?? groups.find((group) => group.agents.includes('*')))?.rules ?? []
}
