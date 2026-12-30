import { describe, expect, test } from 'bun:test'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { addAccountsPrivacy, e2eAdminEmail, KIT_VERSION } from './add-admin'

describe('e2eAdminEmail', () => {
  test('gives each project (and each CI variant) its own address', () => {
    expect(e2eAdminEmail('check-cloudflare-sqlite')).toBe('e2e-admin-check-cloudflare-sqlite@example.com')
    expect(e2eAdminEmail('check-bun-docker-sqlite')).not.toBe(e2eAdminEmail('check-cloudflare-sqlite'))
  })

  test('keeps the local part short and safe', () => {
    const email = e2eAdminEmail(`My App_${'x'.repeat(80)}`)
    expect(email).toMatch(/^e2e-admin-[a-z0-9-]+@example\.com$/)
    expect(email.split('@')[0].length).toBeLessThanOrEqual(64)
    expect(e2eAdminEmail('!!!')).toBe('e2e-admin-app@example.com')
  })
})

describe('kit version', () => {
  test("the base template takes @jgb-solutions/kit from the root catalog, at the accounts add-on's version", async () => {
    const read = (file: string) => Bun.file(join(import.meta.dir, '..', file)).json()
    const root = (await read('template/base/package.json')) as { workspaces: { catalog: Record<string, string> } }
    expect(root.workspaces.catalog['@jgb-solutions/kit']).toBe(KIT_VERSION)
    for (const file of ['template/base/apps/web/package.json', 'template/base/packages/core/package.json']) {
      const pkg = (await read(file)) as { dependencies?: Record<string, string> }
      expect(pkg.dependencies?.['@jgb-solutions/kit'], file).toBe('catalog:')
    }
  })
})

describe('addAccountsPrivacy', () => {
  const base = readFileSync(join(import.meta.dir, '../template/base/apps/web/src/routes/{-$locale}/privacy.tsx'), 'utf8').replaceAll(
    '__APP_SLUG__',
    'demo',
  )

  test("adds the translated Accounts section to the base template's privacy page", () => {
    const next = addAccountsPrivacy(base, 'demo')
    expect(next).not.toBeNull()
    expect(next).toContain("import { ACCOUNTS_PRIVACY } from '@demo/core/accounts-privacy'")
    expect(next).toContain("import { i18nOf, useI18n } from '@/lib/i18n'")
    expect(next).toContain('const { t, locale } = useI18n()')
    expect(next).toContain('{ACCOUNTS_PRIVACY[locale].heading}')
    expect(next?.indexOf('ACCOUNTS_PRIVACY[locale].text')).toBeLessThan(next?.indexOf('privacy.deviceHeading') ?? 0)
  })

  test('is idempotent, and gives up on a page that is not like the template', () => {
    const once = addAccountsPrivacy(base, 'demo')
    expect(once && addAccountsPrivacy(once, 'demo')).toBe(once)
    expect(addAccountsPrivacy('export const x = 1\n', 'demo')).toBeNull()
  })
})
