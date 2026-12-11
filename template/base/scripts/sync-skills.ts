#!/usr/bin/env bun
/**
 * Copies the AI skills that libraries ship inside their npm packages (TanStack does) into
 * .claude/skills, so the agent's guidance always matches the installed versions. Runs after every
 * `bun install` (postinstall). Skills from other sources (oRPC, Cloudflare, Expo…) are committed
 * in .claude/skills directly and are not touched here.
 *
 * Each synced skill gets a prefixed name (e.g. tanstack-start-core) so generic names like
 * "deployment" can't clash. Only the top skill of each tree is listed; its sub-skills (start-core's
 * middleware, server-functions…) stay nested inside it, as the package ships them. The top skill
 * links them by relative path, and every listed skill's description loads into each session, so
 * 5 skills are listed instead of 21.
 *
 * It never deletes a skill it can't copy back (a run in a fresh worktree, with
 * no node_modules yet, deleted 505 committed files). When a source package isn't installed it
 * changes nothing; otherwise it removes only the prefixed skills the installed packages no longer
 * ship, and never all of them at once.
 */
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { join, relative, sep } from 'node:path'

/** Packages whose bundled skills we want (others may ship skills we don't use). */
export const SOURCES = [
  '@tanstack/react-start',
  '@tanstack/start-client-core',
  '@tanstack/start-server-core',
  '@tanstack/router-core',
  '@tanstack/router-plugin',
]
/** Skills not relevant to our projects. */
const SKIP = [/migrate-from-nextjs/]
export const PREFIX = 'tanstack-'

export type SyncReport =
  /** Skills copied, and stale ones removed. */
  | { status: 'synced'; synced: string[]; removed: string[] }
  /** Nothing changed: these packages aren't installed, so their skills can't be copied back. */
  | { status: 'not-installed'; missing: string[] }
  /** Nothing changed: the installed packages ship no skills, which looks like a broken install. */
  | { status: 'no-skills-found' }

/** The top skills under dir: folders with a SKILL.md, not looking inside them (their sub-skills stay theirs). */
function findSkills(dir: string): string[] {
  if (!existsSync(dir)) return []
  return readdirSync(dir).flatMap((entry) => {
    const full = join(dir, entry)
    if (!statSync(full).isDirectory()) return []
    return existsSync(join(full, 'SKILL.md')) ? [full] : findSkills(full)
  })
}

/** Where a package is installed: the root's node_modules (hoisted), or the web app's. */
function packageDir(root: string, pkg: string): string | undefined {
  return [join(root, 'node_modules', pkg), join(root, 'apps/web/node_modules', pkg)].find((dir) => existsSync(join(dir, 'package.json')))
}

export function syncSkills(root: string, sources: readonly string[] = SOURCES): SyncReport {
  const installed = sources.map((pkg) => ({ pkg, dir: packageDir(root, pkg) }))
  const missing = installed.filter((source) => !source.dir).map((source) => source.pkg)
  if (missing.length) return { status: 'not-installed', missing }

  // Every top skill the installed packages ship, by its prefixed name.
  const wanted = new Map<string, string>()
  for (const { dir } of installed) {
    if (!dir) continue
    const base = join(dir, 'skills')
    for (const skillDir of findSkills(base)) {
      const rel = relative(base, skillDir)
      if (SKIP.some((re) => re.test(rel))) continue
      const name =
        PREFIX +
        rel
          .split(sep)
          .join('-')
          .replace(/^tanstack-/, '')
      wanted.set(name, skillDir)
    }
  }
  if (!wanted.size) return { status: 'no-skills-found' }

  const skills = join(root, '.claude/skills')
  const removed: string[] = []
  if (existsSync(skills))
    for (const entry of readdirSync(skills).sort())
      if (entry.startsWith(PREFIX) && !wanted.has(entry)) {
        rmSync(join(skills, entry), { recursive: true })
        removed.push(entry)
      }

  for (const [name, skillDir] of wanted) {
    const dest = join(skills, name)
    // Replaced whole, so files the package dropped from a skill disappear too.
    rmSync(dest, { recursive: true, force: true })
    mkdirSync(dest, { recursive: true })
    // The whole tree, sub-skills included, so the top skill's relative links keep working.
    cpSync(skillDir, dest, { recursive: true, filter: (from) => !SKIP.some((re) => re.test(relative(skillDir, from))) })
    const file = join(dest, 'SKILL.md')
    writeFileSync(file, readFileSync(file, 'utf8').replace(/^name:\s*.*$/m, `name: ${name}`))
  }
  return { status: 'synced', synced: [...wanted.keys()], removed }
}

if (import.meta.main) {
  const report = syncSkills(join(import.meta.dir, '..'))
  if (report.status === 'synced')
    console.log(
      `Synced ${report.synced.length} skills from installed packages into .claude/skills` +
        (report.removed.length ? `; removed ${report.removed.length} no longer shipped` : ''),
    )
  else if (report.status === 'not-installed')
    console.warn(`Skills left as they are: not installed yet (${report.missing.join(', ')}). Run \`bun install\`.`)
  else console.warn('Skills left as they are: the installed packages ship none. Check the install.')
}
