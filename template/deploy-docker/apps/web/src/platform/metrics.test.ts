import { afterEach, expect, test } from 'bun:test'
import { Database } from 'bun:sqlite'
import {
  createAppMetrics,
  createQueryLabels,
  createRegistry,
  createRouteLabel,
  HTTP_BUCKETS,
  metricsPort,
  procedureNames,
  startMetricsServer,
} from './metrics'

const lines = (text: string, prefix: string) => text.split('\n').filter((l) => l.startsWith(prefix))

test('the registry writes Prometheus text: HELP, TYPE, the app label and escaped values', () => {
  const r = createRegistry({ app: 'demo' })
  r.counter('things_total', 'Things.').inc({ kind: 'a"b\\c' }, 2)
  r.gauge('level', 'A level.').set(1.5)
  r.gauge('empty', 'Never set.')
  const text = r.render()
  expect(text).toContain('# HELP things_total Things.\n# TYPE things_total counter\nthings_total{app="demo",kind="a\\"b\\\\c"} 2\n')
  expect(text).toContain('level{app="demo"} 1.5')
  expect(text).not.toContain('empty')
  expect(text.endsWith('\n')).toBe(true)
})

test('histograms are cumulative, with the spec edges, +Inf, sum and count', () => {
  const r = createRegistry({ app: 'demo' })
  const h = r.histogram('http_request_duration_seconds', 'Time.', HTTP_BUCKETS)
  h.observe(0.005, { route: '/' }) // on an edge: counted in le="0.005"
  h.observe(0.2, { route: '/' })
  h.observe(30, { route: '/' }) // past 10 s: only +Inf
  const buckets = lines(r.render(), 'http_request_duration_seconds_bucket').map((l) => /le="([^"]+)"\} (\d+)/.exec(l)?.slice(1))
  expect(buckets.map((b) => b?.[0])).toEqual(['0.005', '0.01', '0.025', '0.05', '0.1', '0.25', '0.5', '1', '2.5', '5', '10', '+Inf'])
  expect(buckets.map((b) => Number(b?.[1]))).toEqual([1, 1, 1, 1, 1, 2, 2, 2, 2, 2, 2, 3])
  expect(r.render()).toContain('http_request_duration_seconds_sum{app="demo",route="/"} 30.205')
  expect(r.render()).toContain('http_request_duration_seconds_count{app="demo",route="/"} 3')
})

test('the event-loop summary gives quantiles 0.5 and 0.99 over its window', () => {
  const r = createRegistry({ app: 'demo' })
  const s = r.summary('eventloop_lag_seconds', 'Lag.', [0.5, 0.99], 100)
  for (let i = 1; i <= 100; i++) s.observe(i / 1000)
  const text = r.render()
  expect(text).toContain('# TYPE eventloop_lag_seconds summary')
  expect(text).toContain('eventloop_lag_seconds{app="demo",quantile="0.5"} 0.051')
  expect(text).toContain('eventloop_lag_seconds{app="demo",quantile="0.99"} 0.1')
  expect(text).toContain('eventloop_lag_seconds_count{app="demo"} 100')
})

test('requests count by route, method and exact status; app_info names the release and Bun', async () => {
  const m = createAppMetrics({ app: 'demo', version: 'abc123' })
  await m.request('/things/$id', 'GET', async () => new Response('', { status: 404 }))
  await m.request('/things/$id', 'BREW', async () => new Response(''))
  await expect(m.request('/', 'POST', async () => Promise.reject(new Error('boom')))).rejects.toThrow('boom')
  const text = m.registry.render()
  expect(text).toContain(`app_info{app="demo",version="abc123",bun="${Bun.version}"} 1`)
  expect(text).toContain('http_requests_total{app="demo",route="/things/$id",method="GET",status="404"} 1')
  expect(text).toContain('http_requests_total{app="demo",route="/things/$id",method="OTHER",status="200"} 1')
  expect(text).toContain('http_requests_total{app="demo",route="/",method="POST",status="500"} 1')
  expect(text).toContain('http_requests_in_flight{app="demo"} 0')
})

test('the route label is a route id or a known procedure, never the raw path', () => {
  const label = createRouteLabel({
    match: (pathname) => (pathname.startsWith('/things/') ? '/things/$id' : pathname === '/' ? '/' : undefined),
    procedures: procedureNames({ items: { list: { '~orpc': {} }, add: { '~orpc': {} } }, greeting: { '~orpc': {} } }),
  })
  expect(label('/things/42')).toBe('/things/$id')
  expect(label('/things/43')).toBe('/things/$id')
  expect(label('/')).toBe('/')
  expect(label('/no/such/page-91873')).toBe('(not found)')
  expect(label('/assets/main-AbC123.js')).toBe('/assets/*')
  expect(label('/api/rpc/items/list')).toBe('rpc:items.list')
  expect(label('/api/rpc/greeting')).toBe('rpc:greeting')
  expect(label('/api/rpc/random-91873')).toBe('rpc:(unknown)')
})

test('SQL labels: a leading name, else collapsed SQL with literals as ?, cut at 80; capped, then "other"', () => {
  const labels = createQueryLabels(2)
  expect(labels.of('/* artist.byId */ SELECT * FROM artists WHERE id = ?')).toBe('artist.byId')
  expect(labels.of("SELECT  *\n FROM items WHERE name = 'x''y' AND n > 42")).toBe('SELECT * FROM items WHERE name = ? AND n > ?')
  expect(labels.of('SELECT 1 FROM a')).toBe('other')
  expect(labels.of('/* artist.byId */ SELECT * FROM artists WHERE id = 7')).toBe('artist.byId')
  expect(createQueryLabels().of(`SELECT ${'x, '.repeat(60)}y FROM t`)).toHaveLength(80)
})

test('SQLite statements are timed; a slow one is logged with its plan, never its parameters', () => {
  const logged: string[] = []
  const m = createAppMetrics({ app: 'demo', version: 'v', log: (line) => logged.push(line) })
  const db = new Database(':memory:')
  m.instrumentSqlite(db, { db: 'app', path: ':memory:' })
  db.run('CREATE TABLE items (id INTEGER PRIMARY KEY, name TEXT)')
  db.prepare('INSERT INTO items (name) VALUES (?)').run('secret-value')
  expect(db.query('/* items.all */ SELECT id, name FROM items').all()).toEqual([{ id: 1, name: 'secret-value' }])
  // A statement made slow on purpose: a recursive count to a few million.
  db.query('WITH RECURSIVE c(x) AS (SELECT 1 UNION ALL SELECT x + 1 FROM c WHERE x < 3000000) SELECT COUNT(*) FROM c WHERE x > ?').get(0)
  const text = m.registry.render()
  expect(text).toContain('sqlite_query_duration_seconds_count{app="demo",db="app",query="items.all"} 1')
  expect(text).toContain('sqlite_query_duration_seconds_count{app="demo",db="app",query="INSERT INTO items (name) VALUES (?)"} 1')
  expect(lines(text, 'sqlite_slow_queries_total')).toHaveLength(1)
  expect(logged).toHaveLength(1)
  const slow = JSON.parse(logged[0] ?? '{}')
  expect(slow).toMatchObject({ event: 'slow query', db: 'app' })
  expect(slow.plan).toBeTruthy()
  expect(logged[0]).not.toContain('secret-value')
  db.close()
})

const SLOW_SQL = 'WITH RECURSIVE c(x) AS (SELECT 1 UNION ALL SELECT x + 1 FROM c WHERE x < 3000000) SELECT COUNT(*) FROM c WHERE x > ?'
/** Each slow statement takes about a second of CPU: on a busy 2-CPU CI runner, a test with three of them passed 5 s. */
const SLOW_TEST_MS = 30_000

/** A fresh in-memory database, instrumented, with a small table. */
function instrumented() {
  const logged: string[] = []
  const m = createAppMetrics({ app: 'demo', version: 'v', log: (line) => logged.push(line) })
  const db = new Database(':memory:')
  m.instrumentSqlite(db, { db: 'app', path: ':memory:' })
  db.run('CREATE TABLE t (id INTEGER PRIMARY KEY)')
  db.run('INSERT INTO t (id) VALUES (1), (2)')
  const count = (query: string) =>
    Number(
      / (\d+)$/.exec(
        lines(m.registry.render(), `sqlite_query_duration_seconds_count{app="demo",db="app",query="${query}"}`)[0] ?? '',
      )?.[1] ?? 0,
    )
  return { m, db, logged, count }
}

test('the cached statement query() returns is wrapped once: each call counts once', () => {
  const { db, count } = instrumented()
  for (let i = 0; i < 5; i++) db.query('SELECT * FROM t WHERE id = ?').all(1)
  expect(count('SELECT * FROM t WHERE id = ?')).toBe(5)
  db.close()
})

test('prepare() twice with the same SQL gives two statements, each counted correctly', () => {
  const { db, count } = instrumented()
  const a = db.prepare('SELECT id FROM t WHERE id > ?')
  const b = db.prepare('SELECT id FROM t WHERE id > ?')
  a.all(0)
  b.all(0)
  b.get(0)
  expect(count('SELECT id FROM t WHERE id > ?')).toBe(3)
  db.close()
})

test(
  'a slow query is counted every time but logged once a minute; slow run() counts too',
  () => {
    const { m, db, logged } = instrumented()
    db.query(SLOW_SQL).get(0)
    db.query(SLOW_SQL).get(0)
    db.run(`CREATE TABLE slow AS ${SLOW_SQL.replace('?', '0')}`)
    const slow = lines(m.registry.render(), 'sqlite_slow_queries_total')
    expect(slow.map((l) => Number(l.split(' ').pop())).reduce((a, b) => a + b, 0)).toBe(3)
    // One line for the repeated query (rate-limited), one for the run(): two labels.
    expect(logged).toHaveLength(2)
    db.close()
  },
  SLOW_TEST_MS,
)

test(
  'a slow INSERT … RETURNING inside a transaction never leaves the connection unable to commit',
  () => {
    const { db, logged } = instrumented()
    db.run('CREATE TABLE s (x INTEGER PRIMARY KEY)')
    const slowInsert = `INSERT INTO s (x) SELECT x FROM (${SLOW_SQL.replace('?', '2999999')}) RETURNING x`.replace(
      'SELECT COUNT(*) FROM c WHERE x > 2999999',
      'SELECT x FROM c WHERE x > 2999999',
    )
    db.transaction(() => db.query(slowInsert).all())()
    // Later transactions still commit, and the slow statement was logged without a plan.
    db.transaction(() => db.query('INSERT INTO t (id) VALUES (3)').run())()
    db.query('INSERT INTO t (id) VALUES (4)').run()
    expect(db.query('SELECT COUNT(*) AS n FROM t').get()).toEqual({ n: 4 })
    expect(JSON.parse(logged.at(-1) ?? '{}').plan).toBe('(in a transaction)')
    // Outside a transaction the same statement is explained, and the connection stays usable.
    db.run('DELETE FROM s')
    db.query(slowInsert).all()
    db.transaction(() => db.query('INSERT INTO t (id) VALUES (5)').run())()
    db.close()
  },
  SLOW_TEST_MS,
)

test('upstream, job and cache helpers', async () => {
  const m = createAppMetrics({ app: 'demo', version: 'v' })
  await m.timeUpstream('deezer', async () => 1)
  await m.timeUpstream(
    'deezer',
    async () => 429,
    (status) => (status === 429 ? 'limited' : 'ok'),
  )
  await expect(m.timeUpstream('deezer', async () => Promise.reject(new Error('down')))).rejects.toThrow()
  await expect(m.timeJob('refresh', async () => Promise.reject(new Error('fail')))).rejects.toThrow()
  await m.timeJob('refresh', async () => undefined)
  m.countCache('pages', true)
  m.countCache('pages', false)
  const text = m.registry.render()
  for (const result of ['ok', 'limited', 'error'])
    expect(text).toContain(`upstream_requests_total{app="demo",source="deezer",result="${result}"} 1`)
  expect(text).toContain('upstream_duration_seconds_count{app="demo",source="deezer"} 3')
  expect(text).toContain('job_runs_total{app="demo",job="refresh",result="error"} 1')
  expect(text).toContain('job_duration_seconds_count{app="demo",job="refresh"} 2')
  expect(text).toContain('cache_requests_total{app="demo",cache="pages",result="hit"} 1')
})

test('countUpstream counts a call that never went out, with no duration', () => {
  const m = createAppMetrics({ app: 'demo', version: 'v' })
  m.countUpstream('deezer', 'limited')
  const text = m.registry.render()
  expect(text).toContain('upstream_requests_total{app="demo",source="deezer",result="limited"} 1')
  expect(text).not.toContain('upstream_duration_seconds')
})

test('table sizes (dbstat) are off unless asked for; file sizes are always on', () => {
  const off = createAppMetrics({ app: 'demo', version: 'v' })
  const a = new Database(':memory:')
  off.instrumentSqlite(a, { db: 'app', path: ':memory:' })
  expect(off.registry.render()).toContain('sqlite_db_size_bytes{app="demo",db="app"}')
  expect(off.registry.render()).not.toContain('sqlite_table_bytes')
  a.close()
  const on = createAppMetrics({ app: 'demo', version: 'v' })
  const b = new Database(':memory:')
  b.run('CREATE TABLE t (id INTEGER PRIMARY KEY)')
  on.instrumentSqlite(b, { db: 'app', path: ':memory:', tableSizes: true })
  // Only where this SQLite has dbstat; without it the option quietly does nothing.
  let hasDbstat = true
  try {
    b.query('SELECT 1 FROM dbstat LIMIT 1').all()
  } catch {
    hasDbstat = false
  }
  expect(on.registry.render().includes('sqlite_table_bytes')).toBe(hasDbstat)
  b.close()
})

let servers: Array<{ stop: (force?: boolean) => unknown }> = []
afterEach(() => {
  for (const s of servers) s.stop(true)
  servers = []
})

test('the metrics server answers GET /metrics only, on its own port; the app port has no /metrics', async () => {
  const m = createAppMetrics({ app: 'demo', version: 'v' })
  const metricsServer = startMetricsServer(m.registry, 0, '127.0.0.1')
  if (!metricsServer) throw new Error('not started')
  // A stand-in app server, measured like src/server.ts measures the real one.
  const app = Bun.serve({
    port: 0,
    hostname: '127.0.0.1',
    fetch: (request) => m.request('/', request.method, async () => new Response('page', { status: 404 })),
  })
  servers.push(metricsServer, app)
  const scrape = await fetch(`http://127.0.0.1:${metricsServer.port}/metrics`)
  expect(scrape.status).toBe(200)
  expect(scrape.headers.get('content-type')).toContain('text/plain; version=0.0.4')
  expect(await scrape.text()).toContain('app_info{app="demo"')
  expect((await fetch(`http://127.0.0.1:${metricsServer.port}/`)).status).toBe(404)
  expect((await fetch(`http://127.0.0.1:${metricsServer.port}/metrics`, { method: 'POST' })).status).toBe(405)
  expect(app.port).not.toBe(metricsServer.port)
  const onApp = await fetch(`http://127.0.0.1:${app.port}/metrics`)
  expect(await onApp.text()).not.toContain('app_info')
})

test('METRICS_PORT turns it on; unset or invalid leaves it off', () => {
  expect(metricsPort('9464')).toBe(9464)
  expect(metricsPort(undefined)).toBeUndefined()
  expect(metricsPort('')).toBeUndefined()
  expect(metricsPort('nope')).toBeUndefined()
  expect(startMetricsServer(createRegistry({ app: 'x' }), undefined)).toBeNull()
})
