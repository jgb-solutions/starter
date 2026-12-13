/**
 * The share image of one page, drawn by the server (src/server/share-cards.ts): pass it to seo().
 *
 *   seo({ title, description, path: `/items/${item.slug}`, locale, image: shareCard('item', item.slug) })
 *
 * `{locale}` stays in the path: seo() puts the page's language in its place, so each language shares
 * its own card. Safe to import from a route's `head` (no server code).
 */
export function shareCard(template: string, slug: string): string {
  return `/og/{locale}/${encodeURIComponent(template)}/${encodeURIComponent(slug)}.png`
}
