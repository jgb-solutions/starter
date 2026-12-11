import { expect, test } from 'bun:test'
import { resolve } from 'node:path'

const TEMPLATE = resolve(import.meta.dir, '../../template')

/**
 * A skill's `!`command`` line runs in the shell each time the skill loads, before anyone reads it
 * (shadcn's ran `npx shadcn@latest info --json`). Vendored skills never do: update-skills.ts FIXES
 * removes such lines.
 */
test('no vendored skill runs a command when it loads', async () => {
  const offenders: string[] = []
  for await (const file of new Bun.Glob('*/.claude/skills/**/*.md').scan({ cwd: TEMPLATE, dot: true })) {
    const text = await Bun.file(resolve(TEMPLATE, file)).text()
    if (/^\s*!`/m.test(text)) offenders.push(file)
  }
  expect(offenders).toEqual([])
})

/**
 * `allowed-tools` runs the commands it names without asking. Vendored skills never pre-approve a
 * package runner (npx, pnpm, yarn): shadcn's and expo-ui's did, at @latest.
 */
test('no vendored skill pre-approves npx, pnpm or yarn', async () => {
  const offenders: string[] = []
  for await (const file of new Bun.Glob('*/.claude/skills/*/SKILL.md').scan({ cwd: TEMPLATE, dot: true })) {
    const text = await Bun.file(resolve(TEMPLATE, file)).text()
    const tools = /^allowed-tools:(.*)$/m.exec(text)?.[1] ?? ''
    if (/\b(npx|pnpm|yarn)\b/.test(tools)) offenders.push(`${file}: ${tools.trim()}`)
  }
  expect(offenders).toEqual([])
})
