/**
 * Cloudflare cache purges for this site's zone (CLOUDFLARE_ZONE_ID, with a token allowed only
 * "Zone → Cache Purge" on that zone: CLOUDFLARE_PURGE_TOKEN). Purge only what changed 
 * 2026-11-14): pages by Cache-Tag, public files by URL. A failure is logged and never fatal: the edge
 * copy then expires on its own TTL.
 */
export type PurgeTarget = { tags: string[] } | { files: string[] }

/** Cloudflare accepts at most 30 tags or URLs per purge call (plan-dependent; 30 fits every plan). */
const PER_CALL = 30

export type Send = (url: string, init: RequestInit) => Promise<Response>

export async function purge(
  zoneId: string,
  token: string,
  target: PurgeTarget,
  send: Send = (url, init) => fetch(url, init),
): Promise<{ ok: boolean; calls: number }> {
  const [key, values] = 'tags' in target ? (['tags', target.tags] as const) : (['files', target.files] as const)
  const unique = [...new Set(values)]
  let ok = true
  let calls = 0
  for (let i = 0; i < unique.length; i += PER_CALL) {
    calls++
    const response = await send(`https://api.cloudflare.com/client/v4/zones/${encodeURIComponent(zoneId)}/purge_cache`, {
      method: 'POST',
      headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
      body: JSON.stringify({ [key]: unique.slice(i, i + PER_CALL) }),
    }).catch((error: unknown) => new Response(String(error), { status: 599 }))
    if (!response.ok) {
      ok = false
      console.error('edge purge failed', key, response.status, (await response.text()).slice(0, 300))
    }
  }
  return { ok, calls }
}
