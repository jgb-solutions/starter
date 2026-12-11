import { expect, test } from 'bun:test'
import { localeOf, translatorFor } from './i18n-core'

test("the phone's first language the app has wins; English otherwise", () => {
  expect(localeOf(['fr-CA', 'en-US'])).toBe('fr')
  expect(localeOf(['de-DE', 'es-MX', 'fr-FR'])).toBe('es')
  expect(localeOf(['ht-HT', 'fr-FR'])).toBe('fr')
  expect(localeOf(['de-DE'])).toBe('en')
  expect(localeOf([])).toBe('en')
})

test('each language has its own words, made once', () => {
  expect(translatorFor('fr')('layout.close')).not.toBe(translatorFor('en')('layout.close'))
  expect(translatorFor('es')).toBe(translatorFor('es'))
})
