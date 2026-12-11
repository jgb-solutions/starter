import { expect, test } from 'bun:test'
import { resolve } from 'node:path'

const TEMPLATE = resolve(import.meta.dir, '../../template')

/** A CLAUDE.md split into its `## ` sections (the text before the first one is `''`). */
async function sections(layer: string): Promise<Map<string, string>> {
  const text = await Bun.file(resolve(TEMPLATE, layer, 'CLAUDE.md')).text()
  const out = new Map<string, string>()
  let heading = ''
  let lines: string[] = []
  for (const line of text.split('\n')) {
    if (line.startsWith('## ')) {
      out.set(heading, lines.join('\n'))
      heading = line.slice(3)
      lines = []
    } else lines.push(line)
  }
  out.set(heading, lines.join('\n'))
  return out
}

/**
 * TanStack-on-Bun projects get db-sqlite-bun's CLAUDE.md instead of base's (a later layer's file
 * replaces an earlier one), so it is a full copy. Only its Bun section is its own; every other
 * section matches base word for word, and its Bun section keeps every rule of base's. Change the
 * shared rules in both files (they drifted apart until 2026-12-06).
 */
test("the TanStack-on-Bun rules match base's, apart from the Bun section", async () => {
  const base = await sections('base')
  const bun = await sections('db-sqlite-bun')
  const isBun = (heading: string) => heading.startsWith('Bun:')
  const shared = (map: Map<string, string>) => [...map].filter(([heading]) => !isBun(heading))
  expect(shared(bun)).toEqual(shared(base))

  const bunOf = (map: Map<string, string>) => [...map].find(([heading]) => isBun(heading))?.[1] ?? ''
  const rules = (text: string) => text.split('\n').filter((line) => line.startsWith('- '))
  const own = rules(bunOf(bun))
  expect(rules(bunOf(base)).filter((rule) => !own.includes(rule))).toEqual([])
})

/** No other layer ships a CLAUDE.md: it would replace the project's rules without this check. */
test('only base and db-sqlite-bun have a CLAUDE.md', async () => {
  const found = await Array.fromAsync(new Bun.Glob('*/CLAUDE.md').scan({ cwd: TEMPLATE }))
  expect(found.sort()).toEqual(['base/CLAUDE.md', 'db-sqlite-bun/CLAUDE.md'])
})
