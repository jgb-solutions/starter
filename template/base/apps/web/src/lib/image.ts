/**
 * Images from other sites (posters, logos, covers) at exactly the size they're shown, as WebP,
 * through wsrv.nl (a free, open-source image proxy and CDN; listed in security-headers.ts). A
 * 1000 px poster shown at 160 px costs about 25 times the bytes it needs.
 *
 * The box is what the image fills on screen, in CSS pixels, padding removed: the 2x copy covers
 * sharp screens. Our own files (paths starting with "/") are left as they are: size them at build
 * time instead. When a page uses it, name wsrv.nl in the privacy policy: it sees visitors' IP
 * addresses when their browser fetches the image.
 *
 *   <img {...sizedImage(show.poster, { width: 160, height: 240 })} alt={show.title} loading="lazy" decoding="async" />
 */
export type ImageBox = { width: number; height: number }

const PROXY = 'https://wsrv.nl/'

export function sizedImage(src: string, box: ImageBox, { quality = 75 }: { quality?: number } = {}) {
  const width = Math.round(box.width)
  const height = Math.round(box.height)
  if (!/^https?:\/\//i.test(src)) return { src, width, height }
  const at = (dpr: number) => {
    const params = new URLSearchParams({ url: src, w: String(width), h: String(height), fit: 'cover', output: 'webp', q: String(quality) })
    if (dpr > 1) params.set('dpr', String(dpr))
    return `${PROXY}?${params}`
  }
  return { src: at(1), srcSet: `${at(1)} 1x, ${at(2)} 2x`, width, height }
}
