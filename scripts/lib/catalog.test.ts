import { afterEach, expect, test } from 'bun:test'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fromCatalog } from './catalog'

const dirs: string[] = []
function project(root: object): string {
  const dir = mkdtempSync(join(tmpdir(), 'catalog-'))
  dirs.push(dir)
  writeFileSync(join(dir, 'package.json'), JSON.stringify(root, null, 2) + '\n')
  return dir
}
const root = (dir: string) => JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8'))
afterEach(() => {
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true })
})

test('a package the catalog lists keeps its version', () => {
  const dir = project({ workspaces: { packages: ['apps/*'], catalog: { '@jgb-solutions/kit': '0.9.0', zod: '4.0.0' } } })
  expect(fromCatalog(dir, '@jgb-solutions/kit', '0.4.0')).toBe('catalog:')
  expect(root(dir).workspaces.catalog['@jgb-solutions/kit']).toBe('0.9.0')
})

test('a package the catalog lacks is added to it, in order', () => {
  const dir = project({ workspaces: { packages: ['apps/*'], catalog: { zod: '4.0.0' } } })
  fromCatalog(dir, '@jgb-solutions/kit', '0.4.0')
  expect(root(dir).workspaces).toEqual({ packages: ['apps/*'], catalog: { '@jgb-solutions/kit': '0.4.0', zod: '4.0.0' } })
})

test('older root files: a workspaces list, or a top-level catalog', () => {
  const list = project({ workspaces: ['apps/*', 'packages/*'] })
  fromCatalog(list, '@orpc/server', '2.0.0')
  expect(root(list).workspaces).toEqual({ packages: ['apps/*', 'packages/*'], catalog: { '@orpc/server': '2.0.0' } })
  const top = project({ workspaces: ['apps/*'], catalog: { zod: '4.0.0' } })
  fromCatalog(top, '@orpc/server', '2.0.0')
  expect(root(top).catalog).toEqual({ '@orpc/server': '2.0.0', zod: '4.0.0' })
  expect(root(top).workspaces).toEqual(['apps/*'])
})
