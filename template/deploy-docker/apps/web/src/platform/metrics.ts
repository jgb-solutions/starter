/**
 * Server metrics for TanStack-on-Bun ("Bun app
 * metrics module"). One file with no dependencies, so an app can copy it as is.
 *
 * - A small registry (counters, gauges, histograms, one summary) rendered in Prometheus's text format.
 * - A second `Bun.serve` on METRICS_PORT (9464 in production) answers only `GET /metrics`. No domain
 *   points at it, so Traefik and Cloudflare never reach it; vmagent scrapes it over dokploy-network every
 *   30 s. Without METRICS_PORT (dev, tests) nothing listens and no timer runs.
 * - Every series carries `app`. Labels stay bounded: `route` is a route id or a procedure name, never a
 *   raw path; `query` is a short SQL label, capped at QUERY_LABEL_CAP.
 * - Cost: a request adds a few counter and bucket increments. A series is made once, on its first use.
 */
import type { Database, Statement } from 'bun:sqlite'
import { heapStats } from 'bun:jsc'
import { statSync } from 'node:fs'

// ---------------------------------------------------------------------------------------------------
// Registry

type Labels = Record<string, string>

export const HTTP_BUCKETS = [0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5, 10]
export const SQL_BUCKETS = [0.0001, 0.00025, 0.0005, 0.001, 0.0025, 0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 1]
export const JOB_BUCKETS = [0.1, 0.5, 1, 5, 10, 30, 60, 300, 900]
export const HEAP_DELTA_BUCKETS = [0, 1e3, 1e4, 1e5, 1e6, 1e7, 1e8]

/** A Prometheus label value, escaped. */
const escape = (value: string) => value.replaceAll('\\', '\\\\').replaceAll('"', '\\"').replaceAll('\n', '\\n')
const labelText = (labels: Labels) =>
  Object.entries(labels)
    .map(([k, v]) => `${k}="${escape(v)}"`)
    .join(',')
/** A number as Prometheus writes it. */
const num = (n: number) => (Number.isFinite(n) ? String(Math.round(n * 1e9) / 1e9) : n > 0 ? '+Inf' : '-Inf')

type Kind = 'counter' | 'gauge' | 'histogram' | 'summary'

type Metric = { name: string; help: string; kind: Kind; render: () => string[] }

export function createRegistry(base: Labels) {
  const metrics: Metric[] = []
  const register = (m: Metric) => {
    metrics.push(m)
  }

  function counter(name: string, help: string) {
    const series = new Map<string, { labels: string; value: number }>()
    register({
      name,
      help,
      kind: 'counter',
      render: () => [...series.values()].map((s) => `${name}{${s.labels}} ${num(s.value)}`),
    })
    return {
      inc(labels: Labels = {}, by = 1) {
        const key = labelText({ ...base, ...labels })
        const s = series.get(key)
        if (s) s.value += by
        else series.set(key, { labels: key, value: by })
      },
    }
  }

  function gauge(name: string, help: string) {
    const series = new Map<string, { labels: string; value: number }>()
    register({
      name,
      help,
      kind: 'gauge',
      render: () => [...series.values()].map((s) => `${name}{${s.labels}} ${num(s.value)}`),
    })
    return {
      set(value: number, labels: Labels = {}) {
        const key = labelText({ ...base, ...labels })
        const s = series.get(key)
        if (s) s.value = value
        else series.set(key, { labels: key, value })
      },
      add(by: number, labels: Labels = {}) {
        const key = labelText({ ...base, ...labels })
        const s = series.get(key)
        if (s) s.value += by
        else series.set(key, { labels: key, value: by })
      },
    }
  }

  function histogram(name: string, help: string, buckets: readonly number[]) {
    type Series = { labels: string; counts: number[]; sum: number; count: number }
    const series = new Map<string, Series>()
    register({
      name,
      help,
      kind: 'histogram',
      render: () =>
        [...series.values()].flatMap((s) => {
          const out: string[] = []
          let cumulative = 0
          buckets.forEach((edge, i) => {
            cumulative += s.counts[i] ?? 0
            out.push(`${name}_bucket{${s.labels},le="${num(edge)}"} ${cumulative}`)
          })
          out.push(
            `${name}_bucket{${s.labels},le="+Inf"} ${s.count}`,
            `${name}_sum{${s.labels}} ${num(s.sum)}`,
            `${name}_count{${s.labels}} ${s.count}`,
          )
          return out
        }),
    })
    return {
      observe(value: number, labels: Labels = {}) {
        const key = labelText({ ...base, ...labels })
        let s = series.get(key)
        if (!s) series.set(key, (s = { labels: key, counts: buckets.map(() => 0), sum: 0, count: 0 }))
        let i = 0
        while (i < buckets.length && value > (buckets[i] ?? Infinity)) i++
        if (i < buckets.length) s.counts[i] = (s.counts[i] ?? 0) + 1
        s.sum += value
        s.count++
      },
    }
  }

  /** A summary over the last `window` observations (quantiles computed when scraped). */
  function summary(name: string, help: string, quantiles: readonly number[], window = 120) {
    const ring: number[] = []
    let next = 0
    let sum = 0
    let count = 0
    register({
      name,
      help,
      kind: 'summary',
      render: () => {
        const sorted = [...ring].sort((a, b) => a - b)
        const labels = labelText(base)
        const at = (q: number) => (sorted.length ? (sorted[Math.min(sorted.length - 1, Math.floor(q * sorted.length))] ?? 0) : 0)
        return [
          ...quantiles.map((q) => `${name}{${labels},quantile="${q}"} ${num(at(q))}`),
          `${name}_sum{${labels}} ${num(sum)}`,
          `${name}_count{${labels}} ${count}`,
        ]
      },
    })
    return {
      observe(value: number) {
        if (ring.length < window) ring.push(value)
        else ring[next] = value
        next = (next + 1) % window
        sum += value
        count++
      },
    }
  }

  return {
    counter,
    gauge,
    histogram,
    summary,
    /** Everything, in Prometheus's text format (version 0.0.4). */
    render(): string {
      const out: string[] = []
      for (const m of metrics) {
        const lines = m.render()
        if (!lines.length) continue
        out.push(`# HELP ${m.name} ${m.help}`, `# TYPE ${m.name} ${m.kind}`, ...lines)
      }
      return out.join('\n') + '\n'
    },
  }
}

export type Registry = ReturnType<typeof createRegistry>

// ---------------------------------------------------------------------------------------------------
// The app's metrics

const METHODS = new Set(['GET', 'HEAD', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'])
/** Requests whose heap change is measured: 1 in HEAP_SAMPLE_EVERY. */
export const HEAP_SAMPLE_EVERY = 20
export const SLOW_QUERY_SECONDS = 0.1
/** A slow query label is logged at most once per SLOW_LOG_EVERY_MS (still counted every time). */
export const SLOW_LOG_EVERY_MS = 60_000
export const QUERY_LABEL_CAP = 500

export function createAppMetrics({
  app,
  version,
  log = (line: string) => console.log(line),
}: {
  app: string
  version: string
  log?: (line: string) => void
}) {
  const r = createRegistry({ app })
  const info = r.gauge('app_info', 'The running release (version = the image commit).')
  info.set(1, { version, bun: Bun.version })

  const requests = r.counter('http_requests_total', 'Requests answered by the Bun server.')
  const duration = r.histogram('http_request_duration_seconds', 'Time to the response headers.', HTTP_BUCKETS)
  const inFlight = r.gauge('http_requests_in_flight', 'Requests being handled now.')
  inFlight.set(0)
  const heapDelta = r.histogram(
    'http_request_heap_delta_bytes',
    `Heap growth during a request, 1 in ${HEAP_SAMPLE_EVERY} sampled.`,
    HEAP_DELTA_BUCKETS,
  )
  const rss = r.gauge('process_resident_memory_bytes', 'Resident memory, sampled every 15 s.')
  const heapUsed = r.gauge('bun_heap_used_bytes', 'JavaScript heap in use, sampled every 15 s.')
  const heapSize = r.gauge('bun_heap_size_bytes', 'JavaScript heap size (JSC), sampled every 15 s.')
  const lag = r.summary('eventloop_lag_seconds', 'How late a 500 ms timer fired (the last minute).', [0.5, 0.99])
  const sqlDuration = r.histogram('sqlite_query_duration_seconds', 'SQLite statements, by short SQL label.', SQL_BUCKETS)
  const sqlSlow = r.counter('sqlite_slow_queries_total', `SQLite statements over ${SLOW_QUERY_SECONDS * 1000} ms.`)
  const dbSize = r.gauge('sqlite_db_size_bytes', 'Database file size, every 5 min.')
  const walSize = r.gauge('sqlite_wal_size_bytes', 'WAL file size, every 5 min.')
  const tableBytes = r.gauge('sqlite_table_bytes', 'Bytes per table (dbstat), every 30 min.')
  const cache = r.counter('cache_requests_total', 'Cache lookups, by hit or miss.')
  const upstream = r.counter('upstream_requests_total', 'Calls to outside sources, by result.')
  const upstreamDuration = r.histogram('upstream_duration_seconds', 'Time of calls to outside sources.', HTTP_BUCKETS)
  const jobs = r.counter('job_runs_total', 'Job runs, by result.')
  const jobDuration = r.histogram('job_duration_seconds', 'Time of job runs.', JOB_BUCKETS)

  let requestNumber = 0

  return {
    registry: r,

    /**
     * Times one request. `route` must be a route id or a procedure name, never the raw path.
     * Every HEAP_SAMPLE_EVERY-th request also records how much the heap grew meanwhile. That's
     * approximate by design: other requests running at the same time and the garbage collector move
     * the same heap, so read it as a trend per route, not one request's own allocation.
     */
    async request(route: string, method: string, handle: () => Promise<Response>): Promise<Response> {
      const m = METHODS.has(method) ? method : 'OTHER'
      const sampled = ++requestNumber % HEAP_SAMPLE_EVERY === 0
      const heapBefore = sampled ? process.memoryUsage().heapUsed : 0
      const started = performance.now()
      inFlight.add(1)
      let status = 500
      try {
        const response = await handle()
        status = response.status
        return response
      } finally {
        inFlight.add(-1)
        duration.observe((performance.now() - started) / 1000, { route, method: m })
        requests.inc({ route, method: m, status: String(status) })
        if (sampled) heapDelta.observe(Math.max(0, process.memoryUsage().heapUsed - heapBefore), { route })
      }
    },

    /** Times a call to an outside source; a thrown error counts as `error`, `limited` is the caller's to say. */
    async timeUpstream<T>(
      source: string,
      fn: () => Promise<T>,
      resultOf: (value: T) => 'ok' | 'error' | 'limited' = () => 'ok',
    ): Promise<T> {
      const started = performance.now()
      try {
        const value = await fn()
        upstream.inc({ source, result: resultOf(value) })
        return value
      } catch (error) {
        upstream.inc({ source, result: 'error' })
        throw error
      } finally {
        upstreamDuration.observe((performance.now() - started) / 1000, { source })
      }
    },

    /** Counts a call that never went out, such as one our own budget refused: no duration. */
    countUpstream(source: string, result: 'ok' | 'error' | 'limited'): void {
      upstream.inc({ source, result })
    },

    /** Times a job run: `ok`, or `error` when it throws. */
    async timeJob<T>(job: string, fn: () => Promise<T>): Promise<T> {
      const started = performance.now()
      try {
        const value = await fn()
        jobs.inc({ job, result: 'ok' })
        return value
      } catch (error) {
        jobs.inc({ job, result: 'error' })
        throw error
      } finally {
        jobDuration.observe((performance.now() - started) / 1000, { job })
      }
    },

    /** Counts one cache lookup. */
    countCache(name: string, hit: boolean): void {
      cache.inc({ cache: name, result: hit ? 'hit' : 'miss' })
    },

    /** Samples memory (every 15 s) and event-loop lag (a 500 ms timer). Timers don't keep the process alive. */
    watchProcess(): void {
      const sample = () => {
        const memory = process.memoryUsage()
        rss.set(memory.rss)
        heapUsed.set(memory.heapUsed)
        heapSize.set(heapStats().heapSize)
      }
      sample()
      setInterval(sample, 15_000).unref()
      let expected = performance.now() + 500
      setInterval(() => {
        const now = performance.now()
        lag.observe(Math.max(0, now - expected) / 1000)
        expected = now + 500
      }, 500).unref()
    },

    /**
     * Times every statement of a bun:sqlite database (prepare, query, run). A statement over 100 ms is
     * counted every time, and logged on one line with its SQL and EXPLAIN QUERY PLAN (never its
     * parameters) at most once a minute per query label, so a slow hot query can't flood the logs.
     * Every 5 minutes the file and WAL sizes are reported. Bytes per table (`dbstat`, every 30 min) are
     * opt-in with `tableSizes: true`, for small databases only: dbstat reads every page synchronously on
     * the request thread, a stall of seconds on a GB-sized file.
     */
    instrumentSqlite(database: Database, { db, path, tableSizes = false }: { db: string; path: string; tableSizes?: boolean }): void {
      const labels = createQueryLabels()
      const original = { query: database.query.bind(database), prepare: database.prepare.bind(database), run: database.run.bind(database) }
      /**
       * The plan of a slow statement. Never inside a transaction, and through a one-off statement
       * finalized at once: an EXPLAIN of an `INSERT … RETURNING` run through the cached query()
       * inside a transaction stayed mid-step, and every later COMMIT on the connection failed
       * ("SQL statements in progress") until a restart.
       */
      const explain = (sql: string): string => {
        if (database.inTransaction) return '(in a transaction)'
        let statement: Statement | undefined
        try {
          statement = original.prepare(`EXPLAIN QUERY PLAN ${sql}`)
          return statement
            .all()
            .map((row) => (row && typeof row === 'object' && 'detail' in row ? String(row.detail) : ''))
            .join(' | ')
        } catch {
          return '(no plan)'
        } finally {
          statement?.finalize()
        }
      }
      /** When each query label was last logged as slow (bounded: labels are capped). */
      const lastSlowLog = new Map<string, number>()
      const record = (sql: string, query: string, started: number) => {
        const ms = performance.now() - started
        sqlDuration.observe(ms / 1000, { db, query })
        if (ms <= SLOW_QUERY_SECONDS * 1000) return
        sqlSlow.inc({ db, query })
        const now = Date.now()
        if (now - (lastSlowLog.get(query) ?? -Infinity) < SLOW_LOG_EVERY_MS) return
        lastSlowLog.set(query, now)
        log(JSON.stringify({ event: 'slow query', db, query, ms: Math.round(ms), sql, plan: explain(sql) }))
      }
      // query() hands back the same cached statement for the same SQL: wrap each statement once.
      const wrapped = new WeakSet<Statement>()
      const timed = (sql: string, statement: Statement): Statement => {
        if (wrapped.has(statement)) return statement
        wrapped.add(statement)
        const query = labels.of(sql)
        for (const name of ['all', 'get', 'run', 'values'] as const) {
          const call = statement[name].bind(statement) as (...args: unknown[]) => unknown
          Object.defineProperty(statement, name, {
            configurable: true,
            value: (...args: unknown[]) => {
              const started = performance.now()
              try {
                return call(...args)
              } finally {
                record(sql, query, started)
              }
            },
          })
        }
        return statement
      }
      Object.defineProperty(database, 'prepare', {
        configurable: true,
        value: (sql: string, ...rest: unknown[]) =>
          timed(sql, (original.prepare as (s: string, ...r: unknown[]) => Statement)(sql, ...rest)),
      })
      Object.defineProperty(database, 'query', { configurable: true, value: (sql: string) => timed(sql, original.query(sql)) })
      Object.defineProperty(database, 'run', {
        configurable: true,
        value: (sql: string, ...params: unknown[]) => {
          const started = performance.now()
          try {
            return (original.run as (s: string, ...p: unknown[]) => unknown)(sql, ...params)
          } finally {
            record(sql, labels.of(sql), started)
          }
        },
      })

      const fileSize = (file: string) => {
        try {
          return statSync(file).size
        } catch {
          return 0
        }
      }
      const sizes = () => {
        dbSize.set(fileSize(path), { db })
        walSize.set(fileSize(`${path}-wal`), { db })
      }
      sizes()
      setInterval(sizes, 5 * 60_000).unref()
      const tables = () => {
        try {
          const rows = original.query('SELECT name, SUM(pgsize) AS bytes FROM dbstat GROUP BY name').all()
          for (const row of rows)
            if (row && typeof row === 'object' && 'name' in row && 'bytes' in row)
              tableBytes.set(Number(row.bytes), { db, table: String(row.name) })
        } catch {
          // This SQLite has no dbstat: skip table sizes (the spec's "only if cheap").
          clearInterval(timer)
        }
      }
      // tableSizes: false for a large file: dbstat reads every page, synchronously, on the request thread.
      if (!tableSizes) return
      const timer = setInterval(tables, 30 * 60_000)
      timer.unref()
      tables()
    },
  }
}

export type AppMetrics = ReturnType<typeof createAppMetrics>

/**
 * Short, stable labels for SQL: the name in a leading comment (`/* artist.byId *\/ SELECT …`) when
 * there is one; otherwise the SQL with whitespace collapsed and literals replaced by `?`, cut at 80
 * characters. After QUERY_LABEL_CAP distinct labels, new ones count as `other`.
 */
export function createQueryLabels(cap = QUERY_LABEL_CAP) {
  const known = new Map<string, string>()
  const labels = new Set<string>()
  return {
    of(sql: string): string {
      const seen = known.get(sql)
      if (seen) return seen
      const named = /^\s*\/\*\s*([\w.:-]{1,80})\s*\*\//.exec(sql)?.[1]
      const label =
        named ??
        sql
          .replace(/'(?:[^']|'')*'/g, '?')
          .replace(/\b\d+(?:\.\d+)?\b/g, '?')
          .replace(/\s+/g, ' ')
          .trim()
          .slice(0, 80)
      const kept = labels.has(label) || labels.size < cap ? label : 'other'
      labels.add(kept)
      if (known.size < cap * 4) known.set(sql, kept)
      return kept
    },
  }
}

/**
 * Serves `GET /metrics` on its own port, and nothing else (404; 405 for other methods). Started only
 * when METRICS_PORT is set. Returns the server, or null when off.
 */
export function startMetricsServer(registry: Registry, port: number | undefined, hostname = '0.0.0.0') {
  if (port === undefined) return null
  return Bun.serve({
    port,
    hostname,
    fetch(request) {
      if (new URL(request.url).pathname !== '/metrics') return new Response('Not found', { status: 404 })
      if (request.method !== 'GET') return new Response('Method not allowed', { status: 405, headers: { allow: 'GET' } })
      return new Response(registry.render(), { headers: { 'content-type': 'text/plain; version=0.0.4; charset=utf-8' } })
    },
  })
}

/** METRICS_PORT as a port number, or undefined (off) when unset or invalid. */
export function metricsPort(value = process.env.METRICS_PORT): number | undefined {
  if (!value) return undefined
  const port = Number(value)
  return Number.isInteger(port) && port >= 0 && port < 65536 ? port : undefined
}

/**
 * The `route` label for a request path: `/assets/*`, `rpc:<procedure>` for a known RPC procedure
 * (`rpc:(unknown)` otherwise), the matched route id, or `(not found)`. Never the raw path.
 */
export function createRouteLabel({
  match,
  procedures,
  rpcPrefix = '/api/rpc/',
}: {
  match: (pathname: string) => string | undefined
  procedures: ReadonlySet<string>
  rpcPrefix?: string
}) {
  return (pathname: string): string => {
    if (pathname.startsWith('/assets/')) return '/assets/*'
    if (pathname.startsWith(rpcPrefix)) {
      const name = pathname.slice(rpcPrefix.length).split('/').filter(Boolean).join('.')
      return procedures.has(name) ? `rpc:${name}` : 'rpc:(unknown)'
    }
    return match(pathname) ?? '(not found)'
  }
}

/** Every procedure's dotted name in an oRPC router (`items.list`). */
export function procedureNames(router: object): Set<string> {
  const names = new Set<string>()
  const walk = (node: object, path: string[]) => {
    for (const [key, value] of Object.entries(node)) {
      if (!value || typeof value !== 'object') continue
      if ('~orpc' in value) names.add([...path, key].join('.'))
      else walk(value, [...path, key])
    }
  }
  walk(router, [])
  return names
}
