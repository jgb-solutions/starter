import { describe, expect, it } from 'bun:test'
import { checkCatalog } from '@jgb-solutions/kit/i18n'
import { loadAccountsMessages } from './accounts-i18n'
import { accountsEn } from './messages/accounts/en'
import { accountsEs } from './messages/accounts/es'
import { accountsFr } from './messages/accounts/fr'

describe('accounts messages', () => {
  const translations = { fr: accountsFr, es: accountsEs }
  for (const [code, catalog] of Object.entries(translations)) {
    it(`${code} has exactly English's keys, placeholders and no empty strings`, () => {
      expect(checkCatalog(accountsEn, catalog)).toEqual([])
    })
  }

  it('loadAccountsMessages returns each language’s catalog', async () => {
    expect(await loadAccountsMessages('en')).toBe(accountsEn)
    expect(await loadAccountsMessages('fr')).toBe(accountsFr)
    expect(await loadAccountsMessages('es')).toBe(accountsEs)
  })
})
