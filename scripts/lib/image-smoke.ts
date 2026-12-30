import { spawnSync } from 'node:child_process'

/**
 * Runs a built TanStack-on-Bun image and checks what only the running container can show (check-variants
 * --image-only): the compiled server starts, its HEALTHCHECK (`/app/server --healthcheck`) turns healthy,
 * pages, the health route and the static files answer (Nitro finds .output/public from inside the
 * executable: src/platform/startup.ts), an unknown /assets file is a 404, it runs as UID 1000, and a stop
 * drains and exits 0. Sentry starts too (a DSN that points nowhere), since its setup runs inside the binary.
 * Returns what failed; an empty list is a pass.
 */
export async function smokeImage(tag: string, log: (line: string) => void): Promise<string[]> {
  const name = `${tag}-smoke`
  const failures: string[] = []
  const docker = (...args: string[]) => spawnSync('docker', args, { encoding: 'utf8' })
  const inspect = (format: string) => docker('inspect', '--format', format, name).stdout.trim()
  const check = (ok: boolean, label: string, detail = '') => {
    if (ok) log(`  ✓ image: ${label}`)
    else {
      log(`  ✘ image: ${label}${detail ? ` (${detail})` : ''}`)
      failures.push(label)
    }
  }

  docker('rm', '-f', name)
  const run = docker(
    'run',
    '-d',
    '--name',
    name,
    '-p',
    '127.0.0.1::3000',
    '-e',
    'SENTRY_DSN=http://public@127.0.0.1:9/1',
    '-e',
    'REDIS_URL=redis://127.0.0.1:1',
    tag,
  )
  if (run.status !== 0) return [`docker run: ${run.stderr.trim()}`]
  try {
    const port = docker('port', name, '3000/tcp').stdout.trim().split('\n')[0]?.split(':').pop()
    const base = `http://127.0.0.1:${port}`

    // The HEALTHCHECK checks every second while the container starts (--start-interval=1s).
    let health = ''
    const started = performance.now()
    while (performance.now() - started < 60_000) {
      health = inspect('{{.State.Health.Status}}')
      if (health === 'healthy' || health === 'unhealthy' || inspect('{{.State.Running}}') !== 'true') break
      await Bun.sleep(500)
    }
    check(health === 'healthy', 'the binary’s HEALTHCHECK turns healthy', `${health}, after ${Math.round(performance.now() - started)} ms`)
    check(inspect('{{.Config.User}}') === '1000:1000', 'runs as UID 1000 (the oven/bun `bun` user)', inspect('{{.Config.User}}'))

    const get = (path: string, init?: RequestInit) => fetch(base + path, { ...init, redirect: 'manual' }).catch(() => null)
    const home = await get('/')
    const html = home?.ok ? await home.text() : ''
    check(Boolean(home?.ok) && html.includes('<h1'), 'GET / renders the home page', String(home?.status))
    const alive = await get('/api/health')
    check(Boolean(alive?.ok), 'GET /api/health answers 200 (the database is open)')
    // check-variants builds with GIT_SHA=check: the deploy check reads the commit from here.
    check(Boolean((await alive?.text())?.includes('"commit":"check"')), 'GET /api/health names the image’s commit')
    check(Boolean((await get('/robots.txt'))?.ok), 'GET /robots.txt (a public file) answers 200')
    // The binary serves public files from beside itself (AOT builds changed where files are looked for).
    const favicon = await get('/favicon.ico')
    check(
      favicon?.ok === true && (await favicon.arrayBuffer()).byteLength > 0,
      'GET /favicon.ico (a public file) answers 200',
      String(favicon?.status),
    )
    // A share card drawn by the compiled server (src/server/share-cards.ts): the native renderer and the
    // fonts in CARDY_DIR work in the image.
    const card = await get('/og/fr/page/home.png')
    check(
      card?.ok === true && card.headers.get('content-type') === 'image/png',
      'GET /og/fr/page/home.png draws a share card',
      `${card?.status} ${card?.headers.get('content-type')}`,
    )

    // Every script the page loads answers 200 and immutable; the build writes a .br copy only where
    // compressing pays (vite.config.ts, compressPublicAssets), so at least one comes back as Brotli.
    const assets = [...new Set(html.match(/\/assets\/[\w.-]+\.js/g) ?? [])]
    const scripts = await Promise.all(
      assets.map(async (path) => ({ path, response: await get(path, { headers: { 'accept-encoding': 'br, gzip' } }) })),
    )
    const broken = scripts.filter(({ response }) => !response?.ok || !/immutable/.test(response.headers.get('cache-control') ?? ''))
    check(
      assets.length > 0 && broken.length === 0,
      'the page’s /assets scripts answer 200, immutable',
      assets.length ? broken.map(({ path, response }) => `${path}: ${response?.status}`).join(', ') : 'no /assets script in the page',
    )
    check(
      scripts.some(({ response }) => response?.headers.get('content-encoding') === 'br'),
      'the precompressed .br copies are served',
      scripts.map(({ path, response }) => `${path}: ${response?.headers.get('content-encoding')}`).join(', '),
    )
    check((await get('/assets/missing-AAAA1111.js'))?.status === 404, 'an unknown /assets file is a 404')

    // A deploy's stop: 5 s more of serving, a drain, exit 0 (src/platform/shutdown.ts), inside the grace period.
    docker('stop', '-t', '25', name)
    check(inspect('{{.State.ExitCode}}') === '0', 'a stop drains and exits 0', `exit ${inspect('{{.State.ExitCode}}')}`)

    const size = Number(docker('image', 'inspect', '--format', '{{.Size}}', tag).stdout.trim())
    log(`  · image size: ${(size / 1024 / 1024).toFixed(1)} MB`)
  } finally {
    if (failures.length) log(docker('logs', '--tail', '60', name).stdout + docker('logs', '--tail', '60', name).stderr)
    docker('rm', '-f', name)
  }
  return failures
}
