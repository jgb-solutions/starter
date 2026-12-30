import { expect, test } from 'bun:test'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { mergeRules, rulesPath } from './rules'

const ROOT = resolve(import.meta.dir, '../..')
const TEMPLATE = join(ROOT, 'template')
const read = (path: string) => Bun.file(resolve(ROOT, path)).text()
const bullets = (text: string) => text.split('\n').filter((line) => line.startsWith('- '))
const bunSection = (text: string) => text.split(/^(?=## )/m).find((part) => part.startsWith('## Bun:')) ?? ''

test('every CLAUDE.md is only the pointer to AGENTS.md', async () => {
  for (const path of ['CLAUDE.md', 'template/base/CLAUDE.md']) {
    const lines = (await read(path)).split('\n').filter(Boolean)
    expect(lines[0]).toBe('@AGENTS.md')
    expect(lines.length).toBeLessThanOrEqual(2)
  }
})

/** A layer's own CLAUDE.md or AGENTS.md would replace the base one: layers use AGENTS.variant.md. */
test('only base ships CLAUDE.md and AGENTS.md', async () => {
  const found = await Array.fromAsync(new Bun.Glob('*/{CLAUDE,AGENTS}.md').scan({ cwd: TEMPLATE }))
  expect(found.sort()).toEqual(['base/AGENTS.md', 'base/CLAUDE.md'])
})

test('TanStack-on-Bun replaces only the Bun section and keeps every rule of it', async () => {
  const base = await read('template/base/AGENTS.md')
  const variant = await read('template/db-sqlite-bun/AGENTS.variant.md')
  const merged = mergeRules(base, variant)
  expect(merged.replace(bunSection(merged), '')).toBe(base.replace(bunSection(base), ''))
  expect(bunSection(merged).trimEnd()).toBe(variant.trimEnd())
  expect(bullets(bunSection(base)).filter((rule) => !bullets(variant).includes(rule))).toEqual([])
})

test('a variant section the rules lack is refused', () => {
  expect(() => mergeRules('# x\n\n## A\n\none\n', '## B\n\ntwo\n')).toThrow('## B')
})

test('add-ons write to AGENTS.md, or to CLAUDE.md in a project created before the rules moved', () => {
  const dir = mkdtempSync(join(tmpdir(), 'rules-'))
  try {
    expect(rulesPath(dir)).toBe(join(dir, 'AGENTS.md'))
    writeFileSync(join(dir, 'CLAUDE.md'), '@AGENTS.md\n\nSee AGENTS.md.\n')
    expect(rulesPath(dir)).toBe(join(dir, 'AGENTS.md'))
    writeFileSync(join(dir, 'CLAUDE.md'), '# app: project rules\n')
    expect(rulesPath(dir)).toBe(join(dir, 'CLAUDE.md'))
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})
