/**
 * Makes every brand file from one source: the site's mark, `branding/icon.svg` at the repo root (a
 * square SVG), and the logo, `branding/logo.svg` when there is one (otherwise the mark beside the
 * site name). Rendered by the Chromium that Playwright installs for the E2E tests (seen in a real app
 * scripts/generate-brand-assets.ts is the fuller version).
 *
 * Into apps/web/public (the website): favicon.svg, favicon.ico (16, 32, 48 px), apple-touch-icon.png
 * (180), icon-192.png, icon-512.png, icon-maskable-512.png and site.webmanifest.
 *
 * Into branding/ (social profiles, press, store listings): the logo on dark and light backgrounds
 * (SVG and PNG), the icon at 1024 px, profile pictures (400 and 1080 px), a 1080 px square post, the
 * 1200×630 share image and banners for LinkedIn, X, Facebook and YouTube. branding/README.md says
 * which file goes where.
 *
 *   bun run brand:assets
 *
 * Re-run after any change to the logo or the colours below, and commit the files (builds don't run
 * a browser).
 */
import { chromium, type Page } from '@playwright/test'
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { SITE } from '@__APP_SLUG__/core/site'

/** The brand colours: keep them in step with --color-page, --color-brand and --color-text in src/styles/globals.css. */
export const BRAND = { background: '#070d1a', accent: '#f59e0b', text: '#e8eaf2', light: '#ffffff', ink: '#111827' }
const FONT = "-apple-system,'Segoe UI',Roboto,Helvetica,Arial,sans-serif"
/** The line under the logo on banners and the square post. Short: banners are small on phones. */
const TAGLINE = SITE.description

const web = fileURLToPath(new URL('..', import.meta.url))
const PUBLIC = join(web, 'public')
const BRANDING = join(web, '../../branding')
const host = new URL(SITE.url).host

const icon = readFileSync(join(BRANDING, 'icon.svg'), 'utf8')
const customLogo = existsSync(join(BRANDING, 'logo.svg')) ? readFileSync(join(BRANDING, 'logo.svg'), 'utf8') : null

function save(dir: string, name: string, data: Buffer | string) {
  const path = join(dir, name)
  mkdirSync(dirname(path), { recursive: true })
  writeFileSync(path, data)
  console.log(`✓ ${path.replace(`${join(web, '../..')}/`, '')} (${(statSync(path).size / 1024).toFixed(1)} KB)`)
}

/** An SVG sized to `width`×`height` CSS pixels, for an <img>-free render inside the page. */
const sized = (svg: string, width: number, height = width) =>
  svg.replace('<svg', `<svg width="${width}" height="${height}" style="display:block"`)

async function render(tab: Page, html: string, width: number, height: number, transparent = false): Promise<Buffer> {
  await tab.setViewportSize({ width, height })
  await tab.setContent(`<!doctype html><html><body style="margin:0;background:transparent">${html}</body></html>`)
  return tab.screenshot({ type: 'png', omitBackground: transparent })
}

/** The mark alone, transparent around it. */
const iconPng = (tab: Page, size: number) => render(tab, sized(icon, size), size, size, true)

/** The mark on a full square of the background colour, at `scale` of the square (maskable and profile icons). */
const iconOnSquare = (tab: Page, size: number, scale: number) =>
  render(
    tab,
    `<div style="width:${size}px;height:${size}px;display:flex;align-items:center;justify-content:center;background:${BRAND.background}">${sized(icon, Math.round(size * scale))}</div>`,
    size,
    size,
  )

/** An .ico holding PNG images (every current browser and Windows read it). */
function ico(images: { size: number; data: Buffer }[]): Buffer {
  const header = Buffer.alloc(6)
  header.writeUInt16LE(1, 2)
  header.writeUInt16LE(images.length, 4)
  let offset = 6 + 16 * images.length
  const entries = images.map(({ size, data }) => {
    const entry = Buffer.alloc(16)
    entry.writeUInt8(size >= 256 ? 0 : size, 0)
    entry.writeUInt8(size >= 256 ? 0 : size, 1)
    entry.writeUInt16LE(1, 4)
    entry.writeUInt16LE(32, 6)
    entry.writeUInt32LE(data.length, 8)
    entry.writeUInt32LE(offset, 12)
    offset += data.length
    return entry
  })
  return Buffer.concat([header, ...entries, ...images.map((image) => image.data)])
}

/**
 * The logo as SVG for a dark or light background: branding/logo.svg as it is, or the mark beside
 * the site name, measured in the browser so the drawing is exactly as wide as the name.
 */
async function logoSvg(tab: Page, tone: 'dark' | 'light'): Promise<string> {
  if (customLogo) return customLogo
  const color = tone === 'dark' ? BRAND.text : BRAND.ink
  const inner = icon.replace(/^[\s\S]*?<svg[^>]*>/, '').replace(/<\/svg>\s*$/, '')
  const viewBox = /viewBox="([^"]+)"/.exec(icon)?.[1] ?? '0 0 64 64'
  const text = (x: number) =>
    `<text x="${x}" y="45" font-family="${FONT.replaceAll('"', "'")}" font-size="38" font-weight="800" fill="${color}">${SITE.name.replace(/[<&]/g, (c) => (c === '<' ? '&lt;' : '&amp;'))}</text>`
  await tab.setContent(`<!doctype html><svg xmlns="http://www.w3.org/2000/svg">${text(0)}</svg>`)
  const width = await tab.evaluate(() => Math.ceil(document.querySelector('text')!.getBBox().width))
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${82 + width + 4} 64"><svg width="64" height="64" viewBox="${viewBox}">${inner}</svg>${text(82)}</svg>`
}

/** A logo SVG rendered `width` pixels wide, transparent around it. */
async function logoPng(tab: Page, svg: string, width: number): Promise<Buffer> {
  const [, , w = 1, h = 1] = (/viewBox="([^"]+)"/.exec(svg)?.[1] ?? '0 0 1 1').split(/\s+/).map(Number)
  const height = Math.round((width * h) / w)
  return render(tab, sized(svg, width, height), width, height, true)
}

const background = `radial-gradient(60% 120% at 85% 120%, ${BRAND.accent}40, transparent 70%), ${BRAND.background}`

/** A banner: the logo and the tagline centred in the area every device shows (`safe`). */
function bannerHtml(logo: string, { width, height, safe }: { width: number; height: number; safe: { width: number; height: number } }) {
  const logoWidth = Math.round(Math.min(safe.width * 0.6, safe.height * 2.6))
  const taglineSize = Math.round(Math.min(logoWidth * 0.05, safe.width / 40))
  return `<div style="width:${width}px;height:${height}px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:${Math.round(taglineSize * 0.9)}px;background:${background};font-family:${FONT}">
  ${logo.replace('<svg', `<svg width="${logoWidth}" style="display:block"`)}
  <p style="margin:0;max-width:${safe.width}px;font-size:${taglineSize}px;line-height:1.3;font-weight:600;color:${BRAND.text};text-align:center">${TAGLINE}</p>
</div>`
}

/** The share image and the square post: logo, tagline and address. */
function cardHtml(logo: string, width: number, height: number) {
  const unit = Math.min(width, height)
  return `<div style="width:${width}px;height:${height}px;box-sizing:border-box;padding:${unit * 0.1}px;display:flex;flex-direction:column;justify-content:center;gap:${unit * 0.06}px;background:${background};font-family:${FONT};color:${BRAND.text}">
  ${logo.replace('<svg', `<svg width="${Math.round(width * 0.5)}" style="display:block"`)}
  <p style="margin:0;font-size:${unit * 0.06}px;line-height:1.3;font-weight:600">${TAGLINE}</p>
  <p style="margin:0;font-size:${unit * 0.045}px;font-weight:700;color:${BRAND.accent}">${host}</p>
</div>`
}

const browser = await chromium.launch()
try {
  const tab = await browser.newPage({ deviceScaleFactor: 1 })

  // The website.
  save(PUBLIC, 'favicon.svg', icon)
  const icoImages = []
  for (const size of [16, 32, 48]) icoImages.push({ size, data: await iconPng(tab, size) })
  save(PUBLIC, 'favicon.ico', ico(icoImages))
  // iOS rounds the corners itself: a full square.
  save(PUBLIC, 'apple-touch-icon.png', await iconOnSquare(tab, 180, 0.8))
  save(PUBLIC, 'icon-192.png', await iconPng(tab, 192))
  save(PUBLIC, 'icon-512.png', await iconPng(tab, 512))
  // Android crops maskable icons to a circle: the mark stays inside the middle 80%.
  save(PUBLIC, 'icon-maskable-512.png', await iconOnSquare(tab, 512, 0.6))
  const manifest = {
    name: SITE.name,
    short_name: SITE.name.length > 12 ? SITE.name.split(/\s+/)[0] : SITE.name,
    description: SITE.description,
    start_url: '/',
    display: 'standalone',
    background_color: BRAND.background,
    theme_color: BRAND.background,
    icons: [
      { src: '/icon-192.png', sizes: '192x192', type: 'image/png' },
      { src: '/icon-512.png', sizes: '512x512', type: 'image/png' },
      { src: '/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  }
  save(PUBLIC, 'site.webmanifest', `${JSON.stringify(manifest, null, 2)}\n`)

  // branding/: everything outside the website.
  for (const tone of ['dark', 'light'] as const) {
    const svg = await logoSvg(tab, tone)
    save(BRANDING, `logo-on-${tone}.svg`, svg)
    save(BRANDING, `logo-on-${tone}.png`, await logoPng(tab, svg, 2000))
  }
  const logo = await logoSvg(tab, 'dark')
  save(BRANDING, 'icon-1024.png', await iconPng(tab, 1024))
  // Profile pictures: full-bleed squares, since every platform crops them to a circle.
  save(BRANDING, 'profile-400.png', await iconOnSquare(tab, 400, 0.7))
  save(BRANDING, 'profile-1080.png', await iconOnSquare(tab, 1080, 0.7))
  save(BRANDING, 'share-1200x630.png', await render(tab, cardHtml(logo, 1200, 630), 1200, 630))
  save(BRANDING, 'post-1080.png', await render(tab, cardHtml(logo, 1080, 1080), 1080, 1080))
  const banners = [
    { name: 'linkedin-banner-1128x191.png', width: 1128, height: 191, safe: { width: 760, height: 150 }, scale: 2 },
    { name: 'x-header-1500x500.png', width: 1500, height: 500, safe: { width: 1100, height: 300 } },
    { name: 'facebook-cover-1640x624.png', width: 1640, height: 624, safe: { width: 1100, height: 420 } },
    { name: 'youtube-banner-2560x1440.png', width: 2560, height: 1440, safe: { width: 1546, height: 423 } },
  ]
  for (const banner of banners) {
    // The small LinkedIn banner at 2× so it stays sharp.
    const page = await browser.newPage({ deviceScaleFactor: banner.scale ?? 1 })
    await page.setViewportSize({ width: banner.width, height: banner.height })
    await page.setContent(`<!doctype html><html><body style="margin:0">${bannerHtml(logo, banner)}</body></html>`)
    save(BRANDING, banner.name, await page.screenshot({ type: 'png' }))
    await page.close()
  }
} finally {
  await browser.close()
}
