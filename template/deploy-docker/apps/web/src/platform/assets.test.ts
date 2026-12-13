import { expect, test } from 'bun:test'
import { mkdtemp, readdir, utimes, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { archiveAssets, archivedAsset, KEEP_MS } from './assets'

test('keeps earlier builds’ files, serves them immutable, and prunes them after KEEP_MS', async () => {
  const build = await mkdtemp(join(tmpdir(), 'build-'))
  const archive = await mkdtemp(join(tmpdir(), 'archive-'))
  await writeFile(join(archive, 'old-AAAA1111.js'), 'old')
  await writeFile(join(build, 'index-BBBB2222.js'), 'new')
  const now = Date.now()
  // The old file was last shipped just over KEEP_MS ago.
  const old = new Date(now - KEEP_MS - 1000)
  await utimes(join(archive, 'old-AAAA1111.js'), old, old)

  const result = await archiveAssets(build, archive, now)
  expect(result).toMatchObject({ copied: 1, pruned: 1 })
  expect(await readdir(archive)).toEqual(['index-BBBB2222.js'])

  const response = await archivedAsset(archive, '/assets/index-BBBB2222.js')
  expect(response?.headers.get('cache-control')).toContain('immutable')
  expect(response?.headers.get('content-type')).toContain('javascript')
  expect(await archivedAsset(archive, '/assets/../secret')).toBeNull()
  expect(await archivedAsset(archive, '/assets/..')).toBeNull()
  expect(await archivedAsset(archive, '/assets/.hidden')).toBeNull()
  expect(await archivedAsset(archive, '/assets/missing.js')).toBeNull()
})

test('serves the archived .br or .gz copy the browser accepts, and the plain file otherwise', async () => {
  const archive = await mkdtemp(join(tmpdir(), 'archive-'))
  await writeFile(join(archive, 'index-CCCC3333.js'), 'plain')
  await writeFile(join(archive, 'index-CCCC3333.js.br'), 'brotli')
  await writeFile(join(archive, 'index-CCCC3333.js.gz'), 'gzip')

  const br = await archivedAsset(archive, '/assets/index-CCCC3333.js', 'gzip, deflate, br, zstd')
  expect(br?.headers.get('content-encoding')).toBe('br')
  expect(br?.headers.get('content-type')).toContain('javascript')
  expect(br?.headers.get('vary')).toBe('accept-encoding')
  expect(await br?.text()).toBe('brotli')

  const gz = await archivedAsset(archive, '/assets/index-CCCC3333.js', 'gzip')
  expect(gz?.headers.get('content-encoding')).toBe('gzip')

  const plain = await archivedAsset(archive, '/assets/index-CCCC3333.js')
  expect(plain?.headers.get('content-encoding')).toBeNull()
  expect(await plain?.text()).toBe('plain')

  // The compressed copies are never served as files of their own.
  expect(await archivedAsset(archive, '/assets/index-CCCC3333.js.br')).toBeNull()
})
