/**
 * Share cards (og:image, twitter:image) drawn on this server by @jgb-solutions/cardy: one PNG per page and
 * language, at /og/<locale>/<template>/<slug>.png (src/routes/og/$locale/$template/$slug.ts), with no
 * bucket. A card's address never changes for the same content, so it is cached for a year (immutable)
 * at the edge and in browsers; give the template a new name or bump `theme.versions` to change one.
 *
 * Add a template to CARDS for each kind of page that has its own card (an item, an article, a profile),
 * and point that page's seo() at it with shareCard() (src/lib/share-card.ts). Cards are drawn only for
 * what CARDS knows, never for text from the address, so visitors can't make the server draw anything
 * else. Anything unknown gets the default card, cached for an hour only.
 * Cardy's README: card fields and limits, the emoji and page templates, themes.
 */
import { createTranslator, type Translator } from '@jgb-solutions/kit/i18n'
import { loadMessages, type Messages } from '@__APP_SLUG__/core/i18n'
import { isLocale, type Locale } from '@__APP_SLUG__/core/locales'
import { SITE } from '@__APP_SLUG__/core/site'
import type { Cardy, CardInput, Theme } from '@jgb-solutions/cardy'
import { join, resolve } from 'node:path'

type Template = CardInput['template']

/**
 * The cards this site draws: template name → the card for a slug in a language, or null when there is no
 * such page. Load the page's own data here (the database, a service) and take its words from `t`.
 */
const CARDS: Record<string, (slug: string, t: Translator<Messages>) => Template | null | Promise<Template | null>> = {
  page: (slug, t) => (slug === 'home' ? { kind: 'page', title: SITE.name, subtitle: t('site.description') } : null),
}

/** The brand on every card: replace the logo with the site's (the same mark as public/favicon.svg). */
const THEME: Omit<Theme, 'colors'> = {
  app: '__APP_SLUG__',
  versions: { emoji: '1', page: '1' },
  domain: new URL(SITE.url).host,
  logo: {
    image: new TextEncoder().encode(
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="14" fill="#f59e0b"/><circle cx="32" cy="32" r="12" fill="#111827"/></svg>',
    ),
    width: 44,
    height: 44,
    text: SITE.name,
  },
}

const YEAR = 'public, max-age=31536000, immutable'
const HOUR = 'public, max-age=3600'

type CardyModule = typeof import('@jgb-solutions/cardy')
let cardy: Promise<{ cardy: Cardy; ValidationError: CardyModule['CardValidationError'] }> | undefined

/**
 * One Cardy per process, loaded on the first card (so a server that can't draw cards still serves pages).
 * In the production image (one compiled executable, no node_modules) the fonts, emoji art and takumi's
 * native renderer are files beside it, in CARDY_DIR (scripts/cardy-files.ts); elsewhere Cardy reads its own.
 */
function getCardy() {
  cardy ??= (async () => {
    const dir = process.env.CARDY_DIR
    // takumi loads its renderer from this path (absolute: the executable's own files live in a virtual folder).
    if (dir) process.env.TAKUMI_CORE_TARGET ??= resolve(dir, 'takumi.node')
    const { artFromTar, CardValidationError, createCardy, demoTheme } = await import('@jgb-solutions/cardy')
    const theme: Theme = { ...THEME, colors: demoTheme.colors }
    if (!dir) return { cardy: await createCardy({ theme }), ValidationError: CardValidationError }
    const read = async (path: string) => new Uint8Array(await Bun.file(join(dir, path)).arrayBuffer())
    const [notoSans, bagelFatOne, art] = await Promise.all([
      read('fonts/NotoSans-wdth-wght.ttf'),
      read('fonts/BagelFatOne-Regular.ttf'),
      read('assets/noto-emoji-svg.tar.zst'),
    ])
    const c = await createCardy({ theme, fonts: { notoSans, bagelFatOne }, art: artFromTar(Bun.zstdDecompressSync(art)) })
    return { cardy: c, ValidationError: CardValidationError }
  })()
  return cardy
}

/** The card for /og/<locale>/<template>/<slug>.png, or the default card for anything unknown. */
export async function shareCardResponse(params: { locale: string; template: string; slug: string }): Promise<Response> {
  const locale: Locale = isLocale(params.locale) ? params.locale : 'en'
  const slug = params.slug.endsWith('.png') ? params.slug.slice(0, -'.png'.length) : null
  const t = createTranslator<Messages>(locale, await loadMessages(locale))
  const { cardy: c, ValidationError } = await getCardy()
  const fallback: Template = { kind: 'page', title: SITE.name, subtitle: t('site.description') }
  const template = isLocale(params.locale) && slug !== null ? await CARDS[params.template]?.(slug, t) : null
  let png: Uint8Array
  let known = Boolean(template)
  try {
    png = (await c.render({ locale, template: template ?? fallback })).png
  } catch (error) {
    // A page whose text breaks a card rule (too long, an unknown emoji) still shares the default card.
    if (!(error instanceof ValidationError)) throw error
    console.warn(`share card ${params.template}/${slug}: ${error.field} ${error.rule}`)
    png = (await c.render({ locale, template: fallback })).png
    known = false
  }
  return new Response(new Uint8Array(png), { headers: { 'content-type': 'image/png', 'cache-control': known ? YEAR : HOUR } })
}
