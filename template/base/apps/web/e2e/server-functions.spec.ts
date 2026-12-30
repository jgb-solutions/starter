/// <reference types="bun-types/sqlite" />
// bun:sqlite's types for this test only: a Worker's code can't use Bun's runtime.
import { Database } from 'bun:sqlite'
import { existsSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { BASE_URL } from './env'
import { expect, open, test } from './fixtures'

/** src/start.ts: with such a file, Start no longer adds its own guard against calls from other sites. */
test('another site can’t call a server function', async ({ page, request }) => {
  await open(page, '/privacy')
  const [answer] = await Promise.all([
    page.waitForResponse((response) => response.url().includes('/_serverFn/')),
    page.getByRole('banner').getByRole('link').first().click(),
  ])
  expect(answer.status()).toBe(200)
  const from = (site: string) => request.get(answer.url(), { headers: { 'sec-fetch-site': site, 'x-tsr-serverfn': 'true' } })
  expect((await from('same-origin')).status()).toBe(200)
  expect((await from('cross-site')).status()).toBe(403)
})

/** The run's own database (playwright.config.ts) refuses this name from now on, and no other. */
const NAME = 'Refused by the database'
function refuseIt() {
  let found = 0
  for (const folder of ['.e2e', '.cloudflare/e2e']) {
    const files = existsSync(folder) ? readdirSync(folder, { recursive: true }).map(String) : []
    for (const file of files.filter((name) => name.endsWith('.sqlite'))) {
      const db = new Database(join(folder, file))
      db.run('PRAGMA busy_timeout = 5000')
      if (db.query("SELECT 1 FROM sqlite_master WHERE name = 'items'").get()) {
        db.run(`CREATE TRIGGER IF NOT EXISTS refuse_it BEFORE INSERT ON items WHEN NEW.name = '${NAME}'
          BEGIN SELECT RAISE(ABORT, 'the reason'); END`)
        found++
      }
      db.close()
    }
  }
  expect(found).toBe(1)
}

test('what the database refuses reaches the page as one plain sentence, in its language', async ({ page, request }) => {
  refuseIt()
  await open(page, '/fr')
  await page.locator('#item-name').fill(NAME)
  const [answer] = await Promise.all([
    page.waitForResponse((response) => response.url().includes('/_serverFn/') && response.request().method() === 'POST'),
    page.locator('#item-name').press('Enter'),
  ])
  const said = await answer.text()
  expect(said).toContain('Something went wrong.')
  await expect(page.getByRole('main').getByRole('alert')).toHaveText('Une erreur s’est produite.')
  const api = await request.post(`${BASE_URL}/api/rpc/items/add`, { data: { json: { name: NAME } } })
  expect(api.status()).toBe(500)
  for (const text of [said, await api.text()]) for (const part of [NAME, 'the reason', 'insert into']) expect(text).not.toContain(part)
})
