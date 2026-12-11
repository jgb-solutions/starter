import { createTranslator, type Translator } from '@jgb-solutions/kit/i18n'
import { type Locale, negotiate } from '@__APP_SLUG__/core/locales'
import type { Messages, Translation } from '@__APP_SLUG__/core/i18n'
import { en } from '@__APP_SLUG__/core/messages/en'
import { es } from '@__APP_SLUG__/core/messages/es'
import { fr } from '@__APP_SLUG__/core/messages/fr'

/**
 * The app's language and its `t`, from the website's catalogs (packages/core/src/messages): the
 * same languages (packages/core/src/locales.ts) and the same words. The app ships them all (a few kilobytes), so a language
 * change in the phone's settings needs no download. Plain functions, testable with `bun test`;
 * the hook is in ./i18n.ts.
 */
const CATALOGS: Record<Locale, Translation> = { en, fr, es }

/** The app's language for the phone's preferred languages (BCP 47 tags, most wanted first): the first one the app has, else English. */
export function localeOf(languageTags: readonly string[]): Locale {
  return negotiate(languageTags.join(','))
}

const translators = new Map<Locale, Translator<Messages>>()

/** `t` for a language, made once. English fills any gap a translation leaves. */
export function translatorFor(locale: Locale): Translator<Messages> {
  let t = translators.get(locale)
  if (!t) {
    t = createTranslator<Messages>(locale, CATALOGS[locale], en)
    translators.set(locale, t)
  }
  return t
}
