#!/usr/bin/env bun
/**
 * Measures how fast this project's tools and (on TanStack-on-Bun) its production server are, so a Bun
 * upgrade or a change can be compared with real numbers (owner, 2026-12-09: "I always want to see any
 * speed difference after updating/upgrading"). Run it on a quiet machine with nothing else heavy
 * running (a dedicated server or CI runner, not a laptop in use), never against production.
 *
 *   bun scripts/bench.ts --variant bun-1.4.5=.@/opt/bun-1.4.5/bun --variant bun-1.5.0=.@/opt/bun-1.5.0/bun
 *   bun scripts/bench.ts --variant before=../before --variant after=.          # two checkouts, same Bun
 *   bun scripts/bench.ts --variant bun-1.4.5=.                                 # one baseline
 *
 * A variant is `<label>=<project folder>[@<bun binary>]`. Rounds alternate the variants (A B A B …) so
 * a noisy neighbour hits both alike; the report gives each number's median and its spread (min–max).
 *
 * Tooling, per round: `bun install` (warm cache), `bun run test`, `bun run typecheck` (bun check),
 * `bun run build`. Runtime, when the build made a Bun server (apps/web/.output/server/index.mjs):
 * time from start to the first 200, idle memory (RSS), then requests per second with p50 and p99
 * latency on each route, from a load generator in this process (the same for every variant).
 *
 * The load average is read at the start and the end; a run where it passed 4 is marked unreliable.
 * Results: <out>/<name>.json (every sample) and <out>/<name>.md (the table).
 *
 * Options: --rounds 3, --routes /,/privacy,… (default: the template's pages and an RPC read),
 * --duration 10 (seconds per route), --connections 16, --port 4319, --out bench-results,
 * --name <file name>, --skip-tooling, --skip-runtime.
 */
import { spawn, spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync } from 'node:fs'
import { cpus, loadavg, totalmem } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { parseArgs } from 'node:util'

type Variant = { label: string; dir: string; bun: string; version: string; sha: string }
type Sample = { round: number; variant: string; metric: string; value: number; unit: string }

const { values } = parseArgs({
  args: Bun.argv.slice(2),
  options: {
    variant: { type: 'string', multiple: true },
    rounds: { type: 'string', default: '3' },
    routes: { type: 'string' },
    duration: { type: 'string', default: '10' },
    connections: { type: 'string', default: '16' },
    port: { type: 'string', default: '4319' },
    out: { type: 'string', default: 'bench-results' },
    name: { type: 'string' },
    'skip-tooling': { type: 'boolean', default: false },
    'skip-runtime': { type: 'boolean', default: false },
  },
})

const RPC_READ = `/api/rpc/items/list?data=${encodeURIComponent(JSON.stringify({ json: {} }))}`
const ROUTES = (values.routes ?? `/,/privacy,${RPC_READ}`).split(',').filter(Boolean)
const ROUNDS = Number(values.rounds)
const DURATION_MS = Number(values.duration) * 1000
const CONNECTIONS = Number(values.connections)
const PORT = Number(values.port)
const LOAD_LIMIT = 4

if (!values.variant?.length) {
  console.error('At least one --variant <label>=<folder>[@<bun binary>] is needed (see the top of scripts/bench.ts).')
  process.exit(1)
}

function text(command: string, args: string[], cwd?: string): string {
  return spawnSync(command, args, { cwd, encoding: 'utf8' }).stdout?.trim() ?? ''
}

const variants: Variant[] = values.variant.map((spec) => {
  const match = /^([^=]+)=([^@]+)(?:@(.+))?$/.exec(spec)
  if (!match) throw new Error(`Bad --variant "${spec}": use <label>=<folder>[@<bun binary>].`)
  const [, label = '', folder = '.', bunPath] = match
  const dir = resolve(folder)
  const bun = bunPath ? resolve(bunPath) : (Bun.which('bun') ?? 'bun')
  return { label, dir, bun, version: text(bun, ['--version']), sha: text('git', ['rev-parse', '--short', 'HEAD'], dir) }
})

const samples: Sample[] = []
const notes: string[] = []
const record = (round: number, variant: Variant, metric: string, value: number, unit: string) =>
  samples.push({ round, variant: variant.label, metric, value, unit })

/** The variant's Bun first on PATH, so `bun run` and everything it starts use that version. */
const envFor = (variant: Variant, extra: Record<string, string> = {}) => ({
  ...process.env,
  PATH: `${dirname(variant.bun)}:${process.env.PATH ?? ''}`,
  CI: '1',
  ...extra,
})

function timed(variant: Variant, args: string[]): number | null {
  const started = performance.now()
  const result = spawnSync(variant.bun, args, {
    cwd: variant.dir,
    env: envFor(variant),
    stdio: ['ignore', 'ignore', 'pipe'],
    encoding: 'utf8',
  })
  const ms = performance.now() - started
  if (result.status !== 0) {
    notes.push(
      `${variant.label}: \`bun ${args.join(' ')}\` failed (exit ${result.status}): ${result.stderr.split('\n').slice(-5).join(' ').slice(0, 300)}`,
    )
    return null
  }
  return ms
}

const TOOLS: [string, string[]][] = [
  ['bun install (warm)', ['install']],
  ['bun test', ['run', 'test']],
  ['bun check', ['run', 'typecheck']],
  ['build', ['run', 'build']],
]

function tooling(round: number, variant: Variant) {
  for (const [metric, args] of TOOLS) {
    const ms = timed(variant, args)
    if (ms !== null) record(round, variant, metric, ms, 'ms')
  }
}

/** Resident memory of a process, in MB: /proc on Linux (CI images may lack ps), ps elsewhere. */
function rssMb(pid: number): number | null {
  const status = `/proc/${pid}/status`
  const fromProc = existsSync(status) ? /VmRSS:\s+(\d+)/.exec(readFileSync(status, 'utf8'))?.[1] : undefined
  const kb = Number(fromProc ?? text('ps', ['-o', 'rss=', '-p', String(pid)]))
  return Number.isFinite(kb) && kb > 0 ? kb / 1024 : null
}

const sleep = (ms: number) => new Promise((done) => setTimeout(done, ms))

/** Requests for `ms` from `connections` loops at once; each latency in ms. */
async function load(url: string, ms: number, connections: number) {
  const latencies: number[] = []
  let errors = 0
  const end = performance.now() + ms
  await Promise.all(
    Array.from({ length: connections }, async () => {
      while (performance.now() < end) {
        const started = performance.now()
        try {
          const response = await fetch(url, { headers: { 'accept-encoding': 'gzip, br' } })
          await response.arrayBuffer()
          if (response.ok) latencies.push(performance.now() - started)
          else errors++
        } catch {
          errors++
        }
      }
    }),
  )
  latencies.sort((a, b) => a - b)
  const at = (q: number) => latencies[Math.min(latencies.length - 1, Math.floor(q * latencies.length))] ?? Number.NaN
  return { rps: latencies.length / (ms / 1000), p50: at(0.5), p99: at(0.99), errors }
}

async function runtime(round: number, variant: Variant) {
  const web = join(variant.dir, 'apps/web')
  const entry = join(web, '.output/server/index.mjs')
  if (!existsSync(entry)) return false
  const base = `http://127.0.0.1:${PORT}`
  // The E2E settings: no jobs, no Dragonfly (its client falls back), rate limits off, a throwaway database.
  const env = envFor(variant, {
    NODE_ENV: 'production',
    E2E: '1',
    JOBS: 'off',
    REDIS_URL: 'redis://127.0.0.1:1',
    DATABASE_PATH: '.bench/bench.sqlite',
    MIGRATIONS_DIR: 'drizzle',
    PORT: String(PORT),
    HOST: '127.0.0.1',
  })
  spawnSync('rm', ['-rf', '.bench'], { cwd: web })
  mkdirSync(join(web, '.bench'), { recursive: true })
  const started = performance.now()
  const server = spawn(variant.bun, ['.output/server/index.mjs'], { cwd: web, env, stdio: 'ignore' })
  try {
    let up = false
    while (performance.now() - started < 30_000) {
      try {
        if ((await fetch(`${base}${ROUTES[0]}`)).ok) {
          up = true
          break
        }
      } catch {}
      await sleep(10)
    }
    if (!up) {
      notes.push(`${variant.label}: the server didn't answer 200 on ${ROUTES[0]} within 30 s.`)
      return true
    }
    record(round, variant, 'start to first 200', performance.now() - started, 'ms')
    await sleep(2000)
    const idle = server.pid ? rssMb(server.pid) : null
    if (idle !== null) record(round, variant, 'idle memory (RSS)', idle, 'MB')
    for (const route of ROUTES) {
      // Warm the route (first renders, caches), then measure.
      for (let i = 0; i < 20; i++) {
        const response = await fetch(`${base}${route}`)
        await response.arrayBuffer()
        if (!response.ok) {
          notes.push(`${variant.label}: ${route} answered ${response.status}; not measured.`)
          break
        }
      }
      const result = await load(`${base}${route}`, DURATION_MS, CONNECTIONS)
      record(round, variant, `${route} req/s`, result.rps, 'req/s')
      record(round, variant, `${route} p50`, result.p50, 'ms')
      record(round, variant, `${route} p99`, result.p99, 'ms')
      if (result.errors) notes.push(`${variant.label} round ${round}: ${route} had ${result.errors} failed requests.`)
    }
    const loaded = server.pid ? rssMb(server.pid) : null
    if (loaded !== null) record(round, variant, 'memory after load (RSS)', loaded, 'MB')
  } finally {
    server.kill('SIGTERM')
    await sleep(500)
    if (server.exitCode === null) server.kill('SIGKILL')
  }
  return true
}

const loadStart = loadavg()
console.log(`Benchmark: ${variants.map((v) => `${v.label} (bun ${v.version}, ${v.sha})`).join(' vs ')}, ${ROUNDS} rounds`)
// Warm-up, not measured: dependencies in the cache, a first build (so the first round isn't the cold one).
for (const variant of variants) {
  timed(variant, ['install'])
  if (!values['skip-tooling']) timed(variant, ['run', 'build'])
}
let hasRuntime = false
for (let round = 1; round <= ROUNDS; round++) {
  // A B, then B A, then A B…: neither variant always goes first.
  const order = round % 2 === 1 ? variants : [...variants].reverse()
  for (const variant of order) {
    console.log(`  round ${round}: ${variant.label}`)
    if (!values['skip-tooling']) tooling(round, variant)
    if (!values['skip-runtime']) hasRuntime = (await runtime(round, variant)) || hasRuntime
  }
}
const loadEnd = loadavg()

// The report.
const median = (list: number[]) => {
  const sorted = [...list].sort((a, b) => a - b)
  const mid = Math.floor(sorted.length / 2)
  return sorted.length % 2 ? (sorted[mid] ?? Number.NaN) : ((sorted[mid - 1] ?? 0) + (sorted[mid] ?? 0)) / 2
}
const metrics = [...new Set(samples.map((s) => s.metric))]
const unitOf = (metric: string) => samples.find((s) => s.metric === metric)?.unit ?? ''
const statsOf = (metric: string, label: string) => {
  const list = samples.filter((s) => s.metric === metric && s.variant === label).map((s) => s.value)
  return list.length ? { median: median(list), min: Math.min(...list), max: Math.max(...list), n: list.length } : null
}
const fmt = (n: number) => (n >= 100 ? n.toFixed(0) : n >= 10 ? n.toFixed(1) : n.toFixed(2))
const higherIsBetter = (metric: string) => metric.endsWith('req/s')
const unreliable = Math.max(loadStart[0] ?? 0, loadEnd[0] ?? 0) > LOAD_LIMIT

const header = ['Metric', ...variants.map((v) => `${v.label} (median, min–max)`)]
if (variants.length === 2) header.push(`${variants[1]?.label} vs ${variants[0]?.label}`)
const rows = metrics.map((metric) => {
  const cells = variants.map((v) => {
    const s = statsOf(metric, v.label)
    return s ? `${fmt(s.median)} ${unitOf(metric)} (${fmt(s.min)}–${fmt(s.max)})` : '–'
  })
  if (variants.length === 2) {
    const a = statsOf(metric, variants[0]?.label ?? '')
    const b = statsOf(metric, variants[1]?.label ?? '')
    if (a && b && a.median) {
      const change = ((b.median - a.median) / a.median) * 100
      const better = higherIsBetter(metric) ? change > 0 : change < 0
      cells.push(`${change >= 0 ? '+' : ''}${change.toFixed(1)}%${Math.abs(change) < 3 ? ' (noise)' : better ? ' better' : ' worse'}`)
    } else cells.push('–')
  }
  return [metric, ...cells]
})

const machine = `${cpus().length} × ${cpus()[0]?.model ?? 'CPU'}, ${(totalmem() / 2 ** 30).toFixed(0)} GB, ${process.platform}`
const name = values.name ?? variants.map((v) => v.label).join('-vs-')
const md = [
  `# Benchmark: ${variants.map((v) => v.label).join(' vs ')}`,
  '',
  `- Date: ${new Date().toISOString()}`,
  `- Machine: ${machine}`,
  ...variants.map((v) => `- ${v.label}: bun ${v.version}, commit ${v.sha || 'unknown'}, ${v.dir}`),
  `- Rounds: ${ROUNDS}, alternating; ${hasRuntime ? `${CONNECTIONS} connections for ${DURATION_MS / 1000} s per route` : 'no Bun server in this project (tooling only)'}`,
  `- Load average (1 min): ${fmt(loadStart[0] ?? 0)} at the start, ${fmt(loadEnd[0] ?? 0)} at the end${unreliable ? ` — **UNRELIABLE: above ${LOAD_LIMIT}**` : ''}`,
  '',
  `| ${header.join(' | ')} |`,
  `| ${header.map(() => '---').join(' | ')} |`,
  ...rows.map((row) => `| ${row.join(' | ')} |`),
  '',
  'Changes under 3% are within the noise of a shared machine.',
  ...(notes.length ? ['', '## Notes', '', ...notes.map((note) => `- ${note}`)] : []),
  '',
].join('\n')

const outDir = resolve(values.out)
mkdirSync(outDir, { recursive: true })
await Bun.write(join(outDir, `${name}.md`), md)
await Bun.write(
  join(outDir, `${name}.json`),
  JSON.stringify(
    {
      name,
      date: new Date().toISOString(),
      machine,
      variants,
      rounds: ROUNDS,
      routes: ROUTES,
      loadStart,
      loadEnd,
      unreliable,
      samples,
      notes,
    },
    null,
    2,
  ),
)
console.log(`\n${md}\nWritten to ${join(outDir, name)}.{md,json}`)
// Exit 0 even when unreliable or a step failed: the report says so, and the run is information, not a gate.
