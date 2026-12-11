import { expect, test } from 'bun:test'
import { mkdir, mkdtemp, readFile, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { RENDER_VERSION } from '../server/cache-policy'
import { plan, purgeChangedAfterDeploy } from './deploy-purge'

const state = (routes: Record<string, string>, publicFiles: Record<string, string>, renderVersion = RENDER_VERSION) => ({
  renderVersion,
  routes,
  publicFiles,
})

test('plans route tags and file URLs for what changed only', () => {
  const before = state({ '/': 'a', '/privacy': 'b' }, { '/favicon.svg': '1', '/robots.txt': '2' })
  expect(plan(null, before)).toEqual({ tags: [], files: [] })
  expect(plan(before, before)).toEqual({ tags: [], files: [] })
  expect(plan(before, state({ '/': 'a', '/privacy': 'c' }, { '/favicon.svg': '9', '/robots.txt': '2' }))).toEqual({
    tags: ['route:/privacy'],
    files: ['/favicon.svg'],
  })
  // A new RENDER_VERSION purges every page.
  expect(plan(before, state(before.routes, before.publicFiles, RENDER_VERSION + 1)).tags).toEqual(['html'])
})

test('purges at Cloudflare, records the state, and purges nothing on the next start', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'deploy-'))
  const publicDir = join(dir, 'public')
  await mkdir(join(publicDir, 'assets'), { recursive: true })
  await writeFile(join(publicDir, 'favicon.svg'), '<svg/>')
  await writeFile(join(publicDir, 'assets', 'index-AAAA1111.js'), 'hashed: never purged')
  const routeChunksFile = join(dir, 'route-chunks.json')
  await writeFile(routeChunksFile, JSON.stringify({ '/': 'a' }))
  const stateFile = join(dir, 'state.json')
  await writeFile(stateFile, JSON.stringify(state({ '/': 'old' }, { '/favicon.svg': 'old' })))

  const bodies: unknown[] = []
  const send = async (_url: string, init: RequestInit) => {
    bodies.push(JSON.parse(String(init.body)))
    return Response.json({ success: true })
  }
  const options = { publicDir, routeChunksFile, stateFile, zoneId: 'zone', token: 'token', send }
  const first = await purgeChangedAfterDeploy(options)
  expect(first.tags).toEqual(['route:/'])
  expect(first.files).toEqual(['/favicon.svg'])
  expect(bodies).toEqual([{ tags: ['route:/'] }, { files: [expect.stringMatching(/\/favicon\.svg$/)] }])
  expect(JSON.parse(await readFile(stateFile, 'utf8')).routes).toEqual({ '/': 'a' })

  bodies.length = 0
  expect(await purgeChangedAfterDeploy(options)).toMatchObject({ tags: [], files: [], ok: true })
  expect(bodies).toEqual([])
})
