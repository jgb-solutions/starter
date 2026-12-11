#!/usr/bin/env bun
/**
 * Re-downloads the vendored AI skills into the template layers from their official sources
 * (skills.sh / GitHub), so new projects start with current guidance. Review the diff before
 * committing: skills run with the agent's full permissions.
 *
 *   bun scripts/update-skills.ts                        every skill
 *   bun scripts/update-skills.ts modern-web-guidance    only the skills named
 *
 * TanStack's skills aren't listed here: they ship inside its npm packages and every project syncs
 * them after install (template/base/scripts/sync-skills.ts).
 */
import { spawnSync } from 'node:child_process'
import { cpSync, existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, relative, resolve } from 'node:path'

const TEMPLATE = resolve(import.meta.dir, '../template')

/**
 * Layer → [GitHub repo, skill names]. Only first-party skills (or a core maintainer's). Each skill's
 * name and description load into every session, so a layer vendors only what most sessions use
 *; the rest are added on demand (see ON_DEMAND).
 */
const SKILLS: Record<string, [string, string[]][]> = {
  base: [
    ['middleapi/orpc', ['orpc', 'orpc-contract']],
    // web-design-guidelines: a review pass over UI code (about 100 short rules, bundled, no network);
    // run it before showing a screen.
    ['vercel-labs/agent-skills', ['vercel-react-best-practices', 'web-design-guidelines']],
    ['cloudflare/skills', ['web-perf']],
    ['anthropics/skills', ['frontend-design']],
    // Rule: "Load the official shadcn and ui-sdk skills before the work."
    // Guidance only (forms, composition, icons, semantic colours): components come from the kit.
    // Vendored with FIXES below: it ran `npx shadcn@latest info` on every load.
    ['shadcn-ui/ui', ['shadcn']],
  ],
  'stack-cloudflare': [['cloudflare/skills', ['cloudflare', 'cf-cli', 'workers-best-practices']]],
  mobile: [
    [
      'expo/skills',
      [
        'expo-router',
        'expo-native-ui',
        // Native controls (SwiftUI on iOS, Jetpack Compose/Material 3 on Android) and the app's design
        // tokens: the platform design skills ("I want beautiful things").
        'expo-ui',
        'expo-design-system',
        'expo-data-fetching',
        'expo-upgrade',
      ],
    ],
    ['vercel-labs/agent-skills', ['vercel-react-native-skills']],
  ],
}

/** Official skills a project adds only when the work needs them, with `bunx skills add <repo> -s <name> -a claude-code`. */
export const ON_DEMAND: Record<string, [string, string[]][]> = {
  'stack-cloudflare': [['cloudflare/skills', ['frameworks-on-cloudflare', 'cf-cli']]],
  // Accounts (add-admin): run its commands with `bunx --bun`, not npx; its email flows don't apply (no emails sent).
  admin: [['better-auth/skills', ['better-auth-best-practices', 'better-auth-security-best-practices']]],
  // Docker (TanStack-on-Bun): its examples are for Node, Go and Python; adapt them to Bun. Image builds
  // on a laptop are heavy jobs.
  'deploy-docker': [['docker/skills', ['docker-build-strategies']]],
  mobile: [
    [
      'expo/skills',
      [
        'eas-app-stores',
        'eas-update',
        'expo-dev-client',
        'expo-overview',
        'expo-project-structure',
        // Motion: the approved patterns win over its "Reanimated always".
        'expo-animation',
        // Porting a web screen: use its mapping tables; don't install the global tools it asks for.
        'expo-web-to-native',
      ],
    ],
  ],
}

/**
 * Example values in upstream docs that secret scanners (GitGuardian) report as leaked passwords,
 * which fails every project's pull request checks. Replaced after each download: [file, find, replace].
 * The eas-app-stores entry still applies when that skill is added on demand (ON_DEMAND).
 */
const REDACTIONS: [string, string, string][] = [
  [
    'eas-app-stores/references/app-store-metadata.md',
    '"demoPassword": "ReviewDemo2025!"',
    `"demoPassword": "<the demo account's password>"`,
  ],
]

/**
 * Chrome's "Modern Web Guidance" (Apache-2.0): only its guides folder, at a pinned commit (CC,
 * 2026-12-05). Its own SKILL.md is left out on purpose: it tells the agent to run an npm CLI at
 * `@latest` with npx before every web task, which breaks our Bun-only and pinned-version rules. Ours
 * (`SKILL.md` in the template, never overwritten here) reads the guides as plain files.
 *
 * To update: read the diff between the two commits on GitHub, change `commit`, run
 * `bun scripts/update-skills.ts modern-web-guidance`, review what changed, commit.
 */
const GUIDES = {
  skill: 'modern-web-guidance',
  layer: 'base',
  repo: 'GoogleChrome/modern-web-guidance',
  commit: '9eb7c2884b645e85d6da1731fcaa96f5146f01a6',
  folder: 'skills/modern-web-guidance/guides',
}

/**
 * Changes to a vendored skill, applied after each download: [skill, file, find, replace]. A find that
 * no longer matches fails the update, so an upstream change is read before it ships.
 * shadcn: its SKILL.md ran `npx shadcn@latest info --json` each time it loaded (a `!` command), and
 * pre-approved npx and pnpm runs of its CLI. Our apps take components from the kit, so the command is
 * removed and the approvals dropped.
 * A test (scripts/lib/skills.test.ts) fails if a vendored skill runs a command on load or pre-approves
 * npx, pnpm or yarn.
 */
const FIXES: [string, string, string, string][] = [
  // expo-ui pre-approved `npx --yes @expo/agent-cli@latest *` (any command of that CLI at @latest, on
  // Node) and installed with it. Kept: its own component list script. Installs go through Expo's
  // installer on Bun.
  [
    'expo-ui',
    'SKILL.md',
    'allowed-tools: "Bash(node *expo-ui/scripts/list-components.js *), Bash(npx --yes @expo/agent-cli@latest *)"',
    'allowed-tools: "Bash(node *expo-ui/scripts/list-components.js *)"',
  ],
  ['expo-ui', 'SKILL.md', 'npx --yes @expo/agent-cli@latest install @expo/ui', 'bunx --bun expo install @expo/ui'],
  [
    'shadcn',
    'SKILL.md',
    'allowed-tools: Bash(npx shadcn@latest *), Bash(pnpm dlx shadcn@latest *), Bash(bunx --bun shadcn@latest *)\n',
    '',
  ],
  [
    'shadcn',
    'SKILL.md',
    '```json\n!`npx shadcn@latest info --json`\n```\n\nThe JSON above contains the project config and installed components.',
    'Not loaded automatically (the starter removed the command that ran on every load). Apps take their components from `@jgb-solutions/kit`: use this skill for its rules, not its CLI. In a project with a `components.json`, run `bunx --bun shadcn@latest info --json` for the project config and installed components.',
  ],
]

/** Folders left out of a vendored skill: scripts, images, evals and other agents' settings. */
const DROP: Record<string, string[]> = { shadcn: ['scripts', 'assets', 'evals', 'agents'] }

/** Applies FIXES and DROP to one vendored skill; false when a fix no longer matches. */
function fix(skill: string, dir: string): boolean {
  for (const folder of DROP[skill] ?? []) rmSync(join(dir, folder), { recursive: true, force: true })
  let ok = true
  for (const [name, file, find, replace] of FIXES) {
    if (name !== skill) continue
    const path = join(dir, file)
    const text = readFileSync(path, 'utf8')
    if (!text.includes(find)) {
      console.error(`✘ ${skill}/${file}: a fix no longer matches; read the upstream change and update FIXES`)
      ok = false
      continue
    }
    writeFileSync(path, text.replace(find, replace))
  }
  if (DROP[skill] || FIXES.some(([name]) => name === skill)) {
    writeFileSync(
      join(dir, 'NOTICE.md'),
      [
        '# Changed from upstream',
        '',
        'Written by `scripts/update-skills.ts`. Never edit by hand.',
        '',
        ...[...new Set(FIXES.filter(([name]) => name === skill).map(([, file]) => file))].map(
          (file) => `- \`${file}\`: changed (FIXES in the starter's update-skills.ts says what and why).`,
        ),
        ...(DROP[skill] ?? []).map(
          (folder) => `- \`${folder}/\`: left out (scripts, images, evals and other agents' settings are not vendored).`,
        ),
        '',
      ].join('\n'),
    )
  }
  return ok
}

/** The skills named on the command line; none named means all of them. */
const only = process.argv.slice(2)
const wanted = (name: string) => only.length === 0 || only.includes(name)

function redact(skillsDir: string) {
  for (const [file, find, replace] of REDACTIONS) {
    const path = join(skillsDir, file)
    if (existsSync(path)) writeFileSync(path, readFileSync(path, 'utf8').replaceAll(find, replace))
  }
}

/** Every Markdown file under a folder, sorted, as paths relative to `root`. */
function markdownFiles(dir: string, root = dir): string[] {
  return readdirSync(dir, { withFileTypes: true })
    .flatMap((entry) => {
      const path = join(dir, entry.name)
      if (entry.isDirectory()) return markdownFiles(path, root)
      return entry.isFile() && entry.name.endsWith('.md') ? [relative(root, path)] : []
    })
    .sort()
}

function updateGuides() {
  const { skill, layer, repo, commit, folder } = GUIDES
  const work = mkdtempSync(join(tmpdir(), 'guides-'))
  const git = (...args: string[]) => spawnSync('git', args, { cwd: work, stdio: ['ignore', 'ignore', 'inherit'] }).status === 0
  // One commit, by its full hash: no branch, no tag, no package manager.
  if (
    !git('init', '-q') ||
    !git('fetch', '-q', '--depth', '1', `https://github.com/${repo}.git`, commit) ||
    !git('checkout', '-q', 'FETCH_HEAD')
  ) {
    console.error(`✘ ${repo}@${commit.slice(0, 10)}`)
    process.exitCode = 1
    return
  }
  const to = join(TEMPLATE, layer, '.claude/skills', skill)
  const files = markdownFiles(join(work, folder))
  // Markdown only: a guide is text to read, never a script, an image or a link to follow.
  rmSync(join(to, 'guides'), { recursive: true, force: true })
  for (const file of files) cpSync(join(work, folder, file), join(to, 'guides', file))
  cpSync(join(work, 'LICENSE'), join(to, 'LICENSE'))

  const title = (file: string) => /^# (.+)$/m.exec(readFileSync(join(to, 'guides', file), 'utf8'))?.[1]?.trim() ?? file
  writeFileSync(
    join(to, 'INDEX.md'),
    [
      '# The guides, by folder',
      '',
      'Written by `scripts/update-skills.ts`. Never edit by hand.',
      '',
      ...files.map((file) => `- \`guides/${file}\`: ${title(file)}`),
      '',
    ].join('\n'),
  )
  writeFileSync(
    join(to, 'NOTICE.md'),
    [
      '# Where these files come from',
      '',
      `- \`guides/\` and \`LICENSE\`: copied without changes from https://github.com/${repo}, folder \`${folder}\`, commit \`${commit}\`. By the Chrome team (the GoogleChrome organisation on GitHub). Licensed under the Apache License, Version 2.0 (see \`LICENSE\`).`,
      "- Left out on purpose: that repository's own `SKILL.md` and its command-line tool.",
      '- `SKILL.md`, `INDEX.md` and this file are ours.',
      '',
    ].join('\n'),
  )
  redact(join(TEMPLATE, layer, '.claude/skills'))
  rmSync(work, { recursive: true, force: true })
  console.log(`✓ ${repo}@${commit.slice(0, 10)}: ${files.length} guides → ${layer}`)
}

if (wanted(GUIDES.skill)) updateGuides()

for (const [layer, sources] of Object.entries(SKILLS)) {
  for (const [repo, all] of sources) {
    const names = all.filter(wanted)
    if (names.length === 0) continue
    const work = mkdtempSync(join(tmpdir(), 'skills-'))
    spawnSync('git', ['init', '-q'], { cwd: work })
    const args = ['--bun', 'skills@latest', 'add', repo, ...names.flatMap((n) => ['-s', n]), '-a', 'claude-code', '-y']
    const result = spawnSync('bunx', args, { cwd: work, stdio: ['ignore', 'ignore', 'inherit'], env: { ...process.env, CI: '1' } })
    if (result.status !== 0) {
      console.error(`✘ ${repo} → ${layer}`)
      process.exitCode = 1
      continue
    }
    for (const name of names) {
      const from = join(work, '.claude/skills', name)
      const to = join(TEMPLATE, layer, '.claude/skills', name)
      if (!existsSync(from)) {
        console.error(`✘ ${repo}@${name} not found`)
        process.exitCode = 1
        continue
      }
      rmSync(to, { recursive: true, force: true })
      cpSync(from, to, { recursive: true })
      redact(join(TEMPLATE, layer, '.claude/skills'))
      if (!fix(name, to)) process.exitCode = 1
      console.log(`✓ ${repo}@${name} → ${layer}`)
    }
    rmSync(work, { recursive: true, force: true })
  }
}
