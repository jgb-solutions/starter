import type { Catalog } from '@jgb-solutions/kit/i18n'
import type { Locale } from './locales'
import type { en } from './messages/en'

/**
 * The app's interface text in three languages (English, French and Spanish;
 * the list lives in locales.ts), shared by the website and the mobile app. English (messages/en.ts)
 * is the source: fr and es must have exactly its keys (a type error otherwise, and messages.test.ts
 * checks placeholders and empty strings). The rules (paths, negotiation, `t`) come from
 * @jgb-solutions/kit/i18n. How to add a string, a page or a language: docs/I18N.md.
 */
export type Messages = typeof en
export type Translation = Catalog<Messages>

/**
 * One language's catalog. Each lives in its own chunk, so a page downloads only its own language's
 * text (no other language, and no message-format library).
 */
export function loadMessages(locale: Locale): Promise<Translation> {
  switch (locale) {
    case 'fr':
      return import('./messages/fr').then((m) => m.fr)
    case 'es':
      return import('./messages/es').then((m) => m.es)
    default:
      return import('./messages/en').then((m) => m.en)
  }
}

/** og:locale for each language (language_TERRITORY, as Facebook expects). */
export const OG_LOCALE: Record<Locale, string> = { en: 'en_US', fr: 'fr_FR', es: 'es_ES' }

/**
 * The bar that offers a visitor their browser's language, written in that language (the page's
 * own catalog is another language's, so the bar can't use it). Short on purpose: three short strings per language.
 */
export const LANGUAGE_OFFER: Record<Locale, { text: string; switch: string; dismiss: string }> = {
  en: { text: 'This page is also in English.', switch: 'Read it in English', dismiss: 'No thanks' },
  fr: { text: 'Cette page existe aussi en français.', switch: 'La lire en français', dismiss: 'Non merci' },
  es: { text: 'Esta página también está en español.', switch: 'Leerla en español', dismiss: 'No, gracias' },
}
