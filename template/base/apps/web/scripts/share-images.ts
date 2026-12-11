/**
 * Makes the share images (1200×630 JPEG) shown when a page is shared on WhatsApp, Facebook,
 * Instagram DMs, X or iMessage: one per card and language, into public/og/<locale>/, with the text
 * from the site's catalogs, so a page shared in French shows a French card. Each card is an HTML
 * layout in the site's colors, rendered by the Chromium that Playwright installs for the E2E tests.
 *
 *   bun run share-images
 *
 * Then set SITE.shareImage to '/og/{locale}/home.jpg' and pass `image: '/og/{locale}/<file>.jpg'`
 * to seo() on the pages that have their own card (seo() puts the page's language in place of
 * `{locale}`). Design the cards for the brand: logo, real photos, page title, domain. Commit the
 * images (production builds don't run a browser), and run this again after changing a page,
 * product, photo or translation. e2e/seo.spec.ts checks every page's image loads, in its language.
 */
import { chromium } from '@playwright/test'
import { mkdirSync, readFileSync } from 'node:fs'
import { extname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createTranslator, type Translator } from '@jgb-solutions/kit/i18n'
import { loadMessages, type Messages } from '@__APP_SLUG__/core/i18n'
import { type Locale, LOCALES } from '@__APP_SLUG__/core/locales'
import { SITE } from '@__APP_SLUG__/core/site'

const web = fileURLToPath(new URL('..', import.meta.url))
const out = join(web, 'public/og')
const domain = new URL(SITE.url).host

type Card = {
  /** File name in public/og, without .jpg. */
  file: string
  eyebrow?: string
  title: string
  text: string
  /** Optional photo under public/, shown on the right. */
  image?: string
}

/**
 * One card per page worth sharing, in one language: take the words from `t`, as the page does.
 * Add products, articles… here (or build the list from content).
 */
const cards = (t: Translator<Messages>): Card[] => [{ file: 'home', title: SITE.name, text: t('site.description') }]

/** Files become data: URIs, so the card renders with no server and no file:// restrictions. */
function dataUri(path: string): string {
  const type = { '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp' }[extname(path)]
  return `data:${type ?? 'application/octet-stream'};base64,${readFileSync(join(web, 'public', path)).toString('base64')}`
}

const escape = (text: string) => text.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!)

function render(card: Card, locale: Locale): string {
  const size = card.title.length > 30 ? 58 : card.title.length > 18 ? 68 : 80
  const photo = card.image
    ? `<div style="width:520px;padding:40px 40px 40px 0;display:flex"><div style="flex:1;border-radius:28px;background:url(${dataUri(card.image)}) center/cover"></div></div>`
    : ''
  // Colors match the @theme tokens in src/styles/globals.css: change both together.
  return `<!doctype html><html lang="${locale}"><head><meta charset="utf-8"><style>
  * { box-sizing: border-box; margin: 0 }
  body { width: 1200px; height: 630px; overflow: hidden; display: flex; color: oklch(92% 0.01 265);
    font-family: ui-sans-serif, system-ui, -apple-system, 'Segoe UI', Roboto, Arial, sans-serif;
    background: radial-gradient(circle at 80% 30%, oklch(72% 0.17 60 / 0.25), transparent 55%), oklch(16% 0.03 265) }
  .text { flex: 1; padding: 64px; display: flex; flex-direction: column; justify-content: center; gap: 24px }
  .eyebrow { font-size: 22px; font-weight: 600; letter-spacing: .2em; text-transform: uppercase; color: oklch(72% 0.17 60) }
  h1 { font-size: ${size}px; font-weight: 900; line-height: 1.05 }
  p { font-size: 28px; line-height: 1.35; color: oklch(75% 0.02 265) }
  .domain { margin-top: 12px; font-size: 24px; font-weight: 600 }
  </style></head><body>
  <div class="text">${card.eyebrow ? `<div class="eyebrow">${escape(card.eyebrow)}</div>` : ''}<h1>${escape(card.title)}</h1><p>${escape(card.text)}</p><div class="domain">${escape(domain)}</div></div>
  ${photo}</body></html>`
}

const browser = await chromium.launch()
const page = await browser.newPage({ viewport: { width: 1200, height: 630 } })
let made = 0
for (const locale of LOCALES) {
  const dir = join(out, locale)
  mkdirSync(dir, { recursive: true })
  for (const card of cards(createTranslator<Messages>(locale, await loadMessages(locale)))) {
    await page.setContent(render(card, locale), { waitUntil: 'load' })
    await page.evaluate(() => document.fonts.ready)
    await page.screenshot({ path: join(dir, `${card.file}.jpg`), type: 'jpeg', quality: 82 })
    made++
  }
}
await browser.close()
console.log(`Made ${made} share image(s) in public/og/<locale>, ${LOCALES.length} languages`)
