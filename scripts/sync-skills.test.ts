import { afterEach, expect, test } from 'bun:test'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { syncSkills } from '../template/base/scripts/sync-skills'

/**
 * The template's postinstall skill sync (template/base/scripts/sync-skills.ts). It must never delete
 * a committed skill it can't copy back: one project lost 505 files when it ran in a fresh worktree.
 */

const roots: string[] = []
afterEach(() => {
  for (const root of roots.splice(0)) rmSync(root, { recursive: true, force: true })
})

function project() {
  const root = mkdtempSync(join(tmpdir(), 'sync-skills-'))
  roots.push(root)
  return root
}

function write(path: string, text: string) {
  mkdirSync(join(path, '..'), { recursive: true })
  writeFileSync(path, text)
}

/** An installed package with these skills (relative paths under its skills/ folder). */
function installPackage(root: string, pkg: string, skills: string[]) {
  write(join(root, 'node_modules', pkg, 'package.json'), JSON.stringify({ name: pkg }))
  for (const skill of skills)
    write(join(root, 'node_modules', pkg, 'skills', skill, 'SKILL.md'), `---\nname: ${skill}\n---\nBody of ${skill}\n`)
}

/** A skill already in the project's .claude/skills, as an app commits it. */
function committedSkill(root: string, name: string) {
  write(join(root, '.claude/skills', name, 'SKILL.md'), `---\nname: ${name}\n---\nCommitted\n`)
}

const skillExists = (root: string, name: string) => existsSync(join(root, '.claude/skills', name, 'SKILL.md'))

test('with nothing installed (a fresh worktree), every committed skill stays', () => {
  const root = project()
  committedSkill(root, 'tanstack-start-core')
  committedSkill(root, 'tanstack-router-core-navigation')
  committedSkill(root, 'orpc')
  const report = syncSkills(root, ['@tanstack/react-start', '@tanstack/router-core'])
  expect(report).toEqual({ status: 'not-installed', missing: ['@tanstack/react-start', '@tanstack/router-core'] })
  for (const name of ['tanstack-start-core', 'tanstack-router-core-navigation', 'orpc']) expect(skillExists(root, name)).toBe(true)
})

test('with one source missing, nothing is removed', () => {
  const root = project()
  installPackage(root, '@tanstack/react-start', ['start-core'])
  committedSkill(root, 'tanstack-router-core-navigation')
  const report = syncSkills(root, ['@tanstack/react-start', '@tanstack/router-core'])
  expect(report).toEqual({ status: 'not-installed', missing: ['@tanstack/router-core'] })
  expect(skillExists(root, 'tanstack-router-core-navigation')).toBe(true)
})

test('installed packages that ship no skills remove nothing', () => {
  const root = project()
  installPackage(root, '@tanstack/react-start', [])
  committedSkill(root, 'tanstack-start-core')
  expect(syncSkills(root, ['@tanstack/react-start'])).toEqual({ status: 'no-skills-found' })
  expect(skillExists(root, 'tanstack-start-core')).toBe(true)
})

test('a full install lists each top skill once, with its sub-skills nested inside, and removes only skills no longer shipped', () => {
  const root = project()
  installPackage(root, '@tanstack/react-start', ['start-core', 'start-core/middleware', 'lifecycle/migrate-from-nextjs'])
  committedSkill(root, 'tanstack-dropped-upstream')
  // A sub-skill an older sync listed on its own: the folded tree replaces it.
  committedSkill(root, 'tanstack-start-core-middleware')
  committedSkill(root, 'orpc')
  const report = syncSkills(root, ['@tanstack/react-start'])
  expect(report).toEqual({
    status: 'synced',
    synced: ['tanstack-start-core'],
    removed: ['tanstack-dropped-upstream', 'tanstack-start-core-middleware'],
  })
  expect(readFileSync(join(root, '.claude/skills/tanstack-start-core/SKILL.md'), 'utf8')).toContain('name: tanstack-start-core')
  // The sub-skill stays where the top skill's relative link ./middleware/SKILL.md points.
  expect(existsSync(join(root, '.claude/skills/tanstack-start-core/middleware/SKILL.md'))).toBe(true)
  expect(skillExists(root, 'tanstack-start-core-middleware')).toBe(false)
  expect(skillExists(root, 'tanstack-lifecycle-migrate-from-nextjs')).toBe(false)
  expect(skillExists(root, 'orpc')).toBe(true)
})

test('a skipped skill inside a kept tree is left out of the copy', () => {
  const root = project()
  installPackage(root, '@tanstack/react-start', ['react-start', 'react-start/migrate-from-nextjs'])
  syncSkills(root, ['@tanstack/react-start'])
  expect(skillExists(root, 'tanstack-react-start')).toBe(true)
  expect(existsSync(join(root, '.claude/skills/tanstack-react-start/migrate-from-nextjs'))).toBe(false)
})

test('packages installed only in apps/web count as installed', () => {
  const root = project()
  installPackage(join(root, 'apps/web'), '@tanstack/router-core', ['router-core'])
  expect(syncSkills(root, ['@tanstack/router-core'])).toEqual({ status: 'synced', synced: ['tanstack-router-core'], removed: [] })
})
