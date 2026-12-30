import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

/** A rules file as its `## ` sections; the first item is the text before them. */
function sections(text: string): string[] {
  return text.split(/^(?=## )/m)
}

/** What names a section: its heading up to a colon ("## Bun: the toolchain" is "## Bun"). */
function sectionName(section: string): string {
  return section.split('\n', 1)[0]!.split(':', 1)[0]!.trim()
}

/** Replaces each section of `rules` that a layer's AGENTS.variant.md has its own version of. */
export function mergeRules(rules: string, variant: string): string {
  const out = sections(rules)
  for (const section of sections(variant).filter((part) => part.startsWith('## '))) {
    const at = out.findIndex((part) => sectionName(part) === sectionName(section))
    if (at < 0) throw new Error(`AGENTS.variant.md: the rules have no "${sectionName(section)}" section to replace`)
    out[at] = `${section.trimEnd()}\n${at === out.length - 1 ? '' : '\n'}`
  }
  return out.join('')
}

/**
 * The file holding a project's rules, for the add-on scripts: AGENTS.md, or CLAUDE.md in a project
 * created before the rules moved (its CLAUDE.md doesn't import AGENTS.md).
 */
export function rulesPath(target: string): string {
  const claude = join(target, 'CLAUDE.md')
  if (existsSync(claude) && !/^@AGENTS\.md\s*$/m.test(readFileSync(claude, 'utf8'))) return claude
  return join(target, 'AGENTS.md')
}
