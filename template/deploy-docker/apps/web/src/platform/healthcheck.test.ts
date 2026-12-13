import { afterAll, describe, expect, it } from 'bun:test'
import { healthcheck } from './healthcheck'

describe('healthcheck', () => {
  let status = 200
  const server = Bun.serve({
    port: 0,
    hostname: '127.0.0.1',
    routes: { '/api/health': () => new Response('{}', { status }) },
    fetch: () => new Response('not found', { status: 404 }),
  })
  afterAll(() => server.stop(true))

  it('is healthy when /api/health answers 2xx', async () => {
    status = 200
    expect(await healthcheck(String(server.port))).toBe(0)
  })

  it('is unhealthy when /api/health fails (a broken database answers 503)', async () => {
    status = 503
    expect(await healthcheck(String(server.port))).toBe(1)
  })

  it('is unhealthy when nothing listens', async () => {
    const closed = Bun.serve({ port: 0, hostname: '127.0.0.1', fetch: () => new Response() })
    const port = String(closed.port)
    await closed.stop(true)
    expect(await healthcheck(port)).toBe(1)
  })

  it('is unhealthy when the request throws', async () => {
    expect(await healthcheck('3000', () => Promise.reject(new Error('timeout')))).toBe(1)
  })
})
