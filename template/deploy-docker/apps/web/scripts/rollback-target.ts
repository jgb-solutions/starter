/**
 * Which image a rollback puts back (.github/workflows/rollback.yml). It changes nothing.
 *
 * Image tags in the registry record what happened:
 *   :<sha>       built from a commit of main (not proof it passed or was live)
 *   :live-<sha>  deployed and verified on the live site (CI's deploy job)
 *   :bad-<sha>   rolled back from
 *   :latest      what the platform was last asked to run
 *
 * WANTED empty: the newest release before :latest's commit in main's history that was verified live
 * and never rolled back from. WANTED set: that commit, if it was verified live.
 *
 * Env: IMAGE (without a tag), WANTED, GITHUB_OUTPUT. No installed packages: CI runs it as is.
 */
import { spawnSync } from 'node:child_process'
import { appendFileSync, readFileSync } from 'node:fs'
import { destructive } from './check-migrations'

/** How far back the default looks. */
const LOOK_BACK = 100

export type Choice = { target: string; from: string; older: boolean; warning?: string }

/** `history`: main's first-parent commits, newest first. `has`: whether a tag is in the registry. */
export function chooseTarget(wanted: string, current: string, history: string[], has: (tag: string) => boolean): Choice {
  const released = (sha: string) => has(`live-${sha}`) && has(sha)
  const at = history.indexOf(current)
  const from = at < 0 ? '' : current
  if (!wanted) {
    if (at < 0) throw new Error("Can't tell which commit :latest is: type the commit to go back to.")
    const target = history.slice(at + 1, at + 1 + LOOK_BACK).find((sha) => released(sha) && !has(`bad-${sha}`))
    if (!target) throw new Error('No earlier release that was verified live: type the commit to go back to.')
    return { target, from, older: true }
  }
  if (!/^[0-9a-f]{7,40}$/i.test(wanted)) throw new Error('The commit must be 7 to 40 hex characters.')
  const found = history.filter((sha) => sha.startsWith(wanted.toLowerCase()))
  const [target] = found
  if (found.length !== 1 || !target)
    throw new Error(found.length ? 'That short SHA matches several commits.' : 'That commit is not on main.')
  if (!released(target)) throw new Error(`No verified image for ${target}: it was never confirmed live.`)
  return {
    target,
    from,
    older: at >= 0 && history.indexOf(target) > at,
    ...(has(`bad-${target}`) ? { warning: 'This release was rolled back from before.' } : {}),
  }
}

function run(command: string, args: string[]) {
  const result = spawnSync(command, args, { encoding: 'utf8', maxBuffer: 32 * 1024 * 1024 })
  return { ok: result.status === 0, out: result.stdout ?? '', err: result.stderr ?? String(result.error ?? '') }
}

function must(command: string, args: string[]): string {
  const result = run(command, args)
  if (!result.ok) throw new Error(`${command} ${args[0]} failed: ${result.err.trim()}`)
  return result.out
}

/** The GIT_SHA an image was built with, from `imagetools inspect --format "{{json .Image}}"`. */
export function builtCommit(json: string): string {
  return /"GIT_SHA=([0-9a-f]{40})"/.exec(json)?.[1] ?? ''
}

if (import.meta.main) {
  const image = process.env.IMAGE ?? ''
  const has = (tag: string) => {
    const result = run('docker', ['buildx', 'imagetools', 'inspect', `${image}:${tag}`])
    if (result.ok) return true
    // Only "no such tag" means no: a login or network error must not skip past a good release.
    if (result.err.includes(`:${tag}: not found`)) return false
    throw new Error(`Can't read the registry: ${result.err.trim()}`)
  }
  try {
    const history = must('git', ['rev-list', '--first-parent', 'HEAD']).split('\n').filter(Boolean)
    const current = has('latest')
      ? builtCommit(must('docker', ['buildx', 'imagetools', 'inspect', `${image}:latest`, '--format', '{{json .Image}}']))
      : ''
    const choice = chooseTarget((process.env.WANTED ?? '').trim(), current, history, has)

    // Migrations the older build doesn't have. They stay applied: a rollback never undoes them.
    const added = choice.older
      ? must('git', ['diff', '--name-only', '--diff-filter=A', choice.target, choice.from, '--', 'apps/web/drizzle/*.sql'])
          .split('\n')
          .filter(Boolean)
      : []
    const risky = added.filter((file) => destructive(readFileSync(file, 'utf8').replace(/destructive-allowed/g, '')).length)
    if (choice.warning) console.log(`::warning::${choice.warning}`)
    if (risky.length)
      console.log(`::warning::These migrations removed or renamed something the older build may still use: ${risky.join(', ')}`)

    const outputs = `target=${choice.target}\nfrom=${choice.from}\nolder=${choice.older}\nmigrations=${added.join(' ')}\n`
    if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, outputs)
    console.log(outputs)
  } catch (error) {
    console.error(`::error::${error instanceof Error ? error.message : error}`)
    process.exit(1)
  }
}
