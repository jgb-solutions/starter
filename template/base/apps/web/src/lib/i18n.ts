import { createTranslator, LOCALE_COOKIE, type Translator } from '@jgb-solutions/kit/i18n'
import { DEFAULT_LOCALE, type Locale, localeFromPath } from '@__APP_SLUG__/core/locales'
import { getRouteApi } from '@tanstack/react-router'
import { loadMessages, type Messages, type Translation } from '@__APP_SLUG__/core/i18n'

/**
 * The page's language and its `t`. The language comes from the address (English unprefixed,
 * /fr/…, /es/…), never from the browser or a cookie, so every address is one language
 * and can be cached and indexed as such (docs/I18N.md).
 */
export type I18n = { locale: Locale; t: Translator<Messages> }

/**
 * What the root route keeps in its context: the language and its catalog, plain data only. The router
 * sends a route's context from the server to the browser, and a function (`t`) can't travel, so `t`
 * is made from this where it is used (`i18nOf`).
 */
export type I18nContext = { locale: Locale; messages: Translation }

const loaded = new Map<Locale, Promise<I18nContext>>()

/** For the root route's beforeLoad: each language's catalog is loaded once, then reused. */
export function i18nFor(pathname: string): Promise<I18nContext> {
  const locale = localeFromPath(pathname)
  let i18n = loaded.get(locale)
  if (!i18n) {
    i18n = loadMessages(locale).then((messages) => ({ locale, messages }))
    loaded.set(locale, i18n)
  }
  return i18n
}

const translators = new WeakMap<Translation, I18n>()

/** The language and `t` of a page's context, made once per catalog: in a route's `head`, `const { t, locale } = i18nOf(match.context.i18n)`. */
export function i18nOf({ locale, messages }: I18nContext): I18n {
  let i18n = translators.get(messages)
  if (!i18n) {
    i18n = { locale, t: createTranslator<Messages>(locale, messages) }
    translators.set(messages, i18n)
  }
  return i18n
}

const root = getRouteApi('__root__')

/** The page's language and `t`, in a component. */
export function useI18n(): I18n {
  return i18nOf(root.useRouteContext({ select: (context) => context.i18n }))
}

/** `const t = useT()`, then `t('home.add')` or `t('home.itemTotal', { count })`: keys and params are typed. */
export function useT(): Translator<Messages> {
  return useI18n().t
}

/** Params for a link that stays in the page's language: `<Link to="/{-$locale}/privacy" params={localeParams(locale)}>`. */
export function localeParams(locale: Locale): { locale: string | undefined } {
  return { locale: locale === DEFAULT_LOCALE ? undefined : locale }
}

/** Remembers a visitor's language for a year, for the language switch (LanguageSwitch; privacy page: "Language"). */
export function rememberLocale(locale: Locale) {
  document.cookie = `${LOCALE_COOKIE}=${locale}; path=/; max-age=31536000; samesite=lax`
}

/** The visitor's remembered choice, if any. */
export function rememberedLocale(): string | undefined {
  return document.cookie
    .split('; ')
    .find((pair) => pair.startsWith(`${LOCALE_COOKIE}=`))
    ?.slice(LOCALE_COOKIE.length + 1)
}
