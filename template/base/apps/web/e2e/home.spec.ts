import { robotsGroups, robotsRulesFor, SEO_TOOL_BOTS } from '@__APP_SLUG__/core/crawlers'
import { expect, open, test } from './fixtures'

test('adds an item and shows it, stored in the database', async ({ page }) => {
  await open(page, '/')
  const name = `Item ${Date.now()}`
  await page.getByLabel('Item name').fill(name)
  await page.getByRole('button', { name: 'Add' }).click()
  await expect(page.getByRole('listitem').filter({ hasText: name })).toBeVisible()

  // Still there after a full reload: it came from the database, not from page state.
  await open(page, '/')
  await expect(page.getByRole('listitem').filter({ hasText: name })).toBeVisible()
})

test('rejects an empty item', async ({ page }) => {
  await open(page, '/')
  await page.getByRole('button', { name: 'Add' }).click()
  await expect(page.getByRole('alert')).toContainText('A name is required.')
})

test('health check, sitemap and robots.txt respond', async ({ request }) => {
  expect((await request.get('/api/health')).status()).toBe(200)
  expect(await (await request.get('/sitemap.xml')).text()).toContain('<urlset')
  expect(await (await request.get('/robots.txt')).text()).toContain('Sitemap:')
})

test('robots.txt shuts out the SEO tools and lets search engines in', async ({ request }) => {
  const robots = await (await request.get('/robots.txt')).text()
  const seoGroup = robotsGroups(robots).find((group) => group.agents.includes(SEO_TOOL_BOTS[0]))
  expect(seoGroup?.agents).toEqual([...SEO_TOOL_BOTS])
  expect(seoGroup?.rules).toEqual(['Disallow: /'])
  for (const agent of ['*', 'Googlebot', 'Bingbot', 'DuckDuckBot', 'OAI-SearchBot', 'ChatGPT-User', 'Claude-User', 'PerplexityBot']) {
    expect(robotsRulesFor(robots, agent), agent).toEqual(['Allow: /'])
  }
})

test('pages carry the security headers', async ({ request }) => {
  const res = await request.get('/')
  expect(res.headers()['content-security-policy']).toContain("default-src 'self'")
  expect(res.headers()['x-frame-options']).toBe('DENY')
})

test('every script carries the response nonce', async ({ request }) => {
  const nonceOf = async () => {
    const res = await request.get('/')
    const csp = res.headers()['content-security-policy'] ?? ''
    const nonce = /'nonce-([^']+)'/.exec(csp)?.[1]
    expect(csp).toContain("'strict-dynamic'")
    expect(csp).not.toContain("'unsafe-eval'")
    expect(nonce, 'a nonce in script-src').toBeTruthy()
    const html = await res.text()
    const scripts = [...html.matchAll(/<script\b[^>]*>/g)].map(([tag]) => tag)
    expect(scripts.length).toBeGreaterThan(0)
    for (const tag of scripts) expect(tag, tag).toContain(`nonce="${nonce}"`)
    return nonce
  }
  // A new nonce on every response.
  expect(await nonceOf()).not.toBe(await nonceOf())
})
