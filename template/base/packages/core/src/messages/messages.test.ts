import { describe, expect, it } from 'bun:test'
import { checkCatalog } from '@jgb-solutions/kit/i18n'
import { loadMessages } from '../i18n'
import { en } from './en'
import { es } from './es'
import { fr } from './fr'

describe('messages', () => {
  const translations = { fr, es }
  for (const [code, catalog] of Object.entries(translations)) {
    it(`${code} has exactly English's keys, placeholders and no empty strings`, () => {
      expect(checkCatalog(en, catalog)).toEqual([])
    })
  }

  it('loadMessages returns each language’s catalog', async () => {
    expect(await loadMessages('en')).toBe(en)
    expect(await loadMessages('fr')).toBe(fr)
    expect(await loadMessages('es')).toBe(es)
  })
})
