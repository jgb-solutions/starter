import { afterAll, beforeAll, beforeEach, expect, test } from 'bun:test'
import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { verifyDeploy } from './verify-deploy'

const OLD = 'a'.repeat(40)
const NEW = 'b'.repeat(40)
const PAGE = '<html><h1 class="title">Hi</h1></html>'

/** A small stand-in for the live site; each test changes what it answers. */
let site: Record<string, { status?: number; body: string }>
let commits: string[]
const server = createServer((request, response) => {
  const path = new URL(request.url ?? '/', 'http://localhost').pathname
  if (path === '/api/health') {
    // Each ask takes the next commit; the last one stays.
    const commit = commits.length > 1 ? commits.shift() : commits[0]
    response.end(JSON.stringify({ ok: true, commit }))
    return
  }
  const answer = site[path] ?? { status: 404, body: 'not found' }
  response.statusCode = answer.status ?? 200
  response.end(answer.body)
})
let base = ''

beforeAll(async () => {
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done))
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
})
afterAll(() => void server.close())
beforeEach(() => {
  commits = [NEW]
  site = {
    '/': { body: PAGE },
    '/sitemap.xml': { body: '<url><loc>https://site.example/</loc></url><url><loc>https://site.example/privacy</loc></url>' },
    '/privacy': { body: PAGE },
  }
})

const check = () => verifyDeploy({ base, commit: NEW, waitMs: 300, intervalMs: 5 })

test('passes once the new commit answers and the pages load', async () => {
  commits = [OLD, OLD, NEW, OLD, NEW]
  expect(await check()).toEqual([])
})

test('fails when the old build keeps answering', async () => {
  commits = [OLD]
  expect((await check())[0]).toContain('did not settle')
})

test('fails on a broken home or inner page, and names it', async () => {
  site['/'] = { status: 500, body: '' }
  site['/privacy'] = { body: '<html>blank</html>' }
  expect(await check()).toEqual(['/: status 500, expected 200', '/privacy: no h1'])
})

test('fails when a script or stylesheet of the home page is gone', async () => {
  site['/'] = { body: `${PAGE}<link rel="stylesheet" href="/assets/app.css"><script src="/assets/app.js"></script>` }
  site['/assets/app.css'] = { body: 'h1{}' }
  expect(await check()).toEqual(['/assets/app.js: status 404, expected 200'])
})

test('fails when a missing page answers 200', async () => {
  site[`/deploy-check-missing-${NEW.slice(0, 7)}`] = { body: PAGE }
  expect((await check())[0]).toContain('expected 404')
})

test('fails on an empty sitemap, and on one with only the home page', async () => {
  site['/sitemap.xml'] = { body: '<urlset></urlset>' }
  expect(await check()).toContain('/sitemap.xml: no <loc> entry')
  site['/sitemap.xml'] = { body: '<url><loc>https://site.example/</loc></url>' }
  expect(await check()).toEqual(['/sitemap.xml: no page other than the home page'])
})
