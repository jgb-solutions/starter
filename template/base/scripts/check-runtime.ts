/**
 * Fails when a package.json script would start a tool on Node. The root's `bun run lint`, `build`… run
 * each workspace's script through Bun's workspace runner (`bun run --workspaces`), which reads only the
 * root bunfig.toml, not the workspace's own: its `[run] bun = true` doesn't apply there. So every
 * command in a script starts with `bun` (`bun --bun eslint .`, `bun check`, `bun scripts/x.ts`) or
 * `bunx --bun`, never with `node`, a bare tool name or a plain `bunx` (plain shell commands like `cd`,
 * `echo` or `rm` are fine).
 * The Expo app stays on Node on purpose (Metro and eas): workspaces that depend on `expo` are skipped.
 * Cloudflare's `cf` CLI and Vite run on Node in workspaces that depend on `cf` (
 * "Migrate now, Node for cf"): they load cloudflare.config.ts through Node's module hooks, which Bun
 * doesn't have yet. There, a bare `cf …` or `vite …` is allowed, and nothing else.
 */
type Pkg = {
  name?: string
  scripts?: Record<string, string>
  dependencies?: Record<string, string>
  devDependencies?: Record<string, string>
  workspaces?: string[] | { packages?: string[] }
}

const root: Pkg = await Bun.file('package.json').json()
const patterns = Array.isArray(root.workspaces) ? root.workspaces : (root.workspaces?.packages ?? [])

const files = ['package.json']
for (const pattern of patterns) {
  for await (const file of new Bun.Glob(`${pattern}/package.json`).scan('.')) files.push(file)
}

/** The commands a script runs: split on &&, ||, ; and |. */
const commands = (script: string) =>
  script
    .split(/&&|\|\||;|\|/)
    .map((part) => part.trim())
    .filter(Boolean)

/** Shell commands that start no tool: allowed as they are. */
const SHELL = new Set(['cd', 'echo', 'test', 'true', 'false', 'exit', 'sleep', 'rm', 'mkdir', 'cp', 'mv', 'cat'])

/** Tools that run on Node where the workspace uses cf (see above). */
const NODE_FOR_CF = new Set(['cf', 'vite'])

const onBun = (command: string) => /^bun(\s|$)/.test(command) || /^bunx\s+--bun\s/.test(command) || SHELL.has(command.split(/\s/)[0] ?? '')

const problems: string[] = []
for (const file of files.sort()) {
  const pkg: Pkg = await Bun.file(file).json()
  if (pkg.dependencies?.expo) continue
  const usesCf = Boolean(pkg.devDependencies?.cf ?? pkg.dependencies?.cf)
  for (const [name, script] of Object.entries(pkg.scripts ?? {})) {
    for (const command of commands(script)) {
      if (usesCf && NODE_FOR_CF.has(command.split(/\s/)[0] ?? '')) continue
      if (!onBun(command)) problems.push(`${file} "${name}": \`${command}\``)
    }
  }
}

if (problems.length > 0) {
  console.error('These commands would run on Node; start them with `bun --bun` (or `bunx --bun`):')
  for (const problem of problems) console.error(`  ${problem}`)
  process.exit(1)
}
console.log(
  `Every script runs on Bun (${files.length} package.json files checked; Expo skipped, cf and Vite allowed on Node where cf is used).`,
)
