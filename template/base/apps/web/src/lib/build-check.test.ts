import { afterAll, beforeEach, describe, expect, mock, test } from 'bun:test'
import { reloadIfNewBuild } from './build-check'

const html = (entry: string) => `<!DOCTYPE html><html><head></head><body><script type="module" src="${entry}" async></script></body></html>`

let reload = mock(() => {})
let storage = new Map<string, string>()
const realFetch = globalThis.fetch
const serverSends = (body: string, status = 200) =>
  Object.assign(globalThis, { fetch: mock(() => Promise.resolve(new Response(body, { status }))) })

beforeEach(() => {
  reload = mock(() => {})
  storage = new Map()
  Object.assign(globalThis, {
    window: { location: { reload, assign: mock(() => {}) } },
    sessionStorage: {
      getItem: (key: string) => storage.get(key) ?? null,
      setItem: (key: string, value: string) => storage.set(key, value),
    },
  })
})
afterAll(() => Object.assign(globalThis, { fetch: realFetch }))

describe('an error page after a deploy', () => {
  test('the home page names another entry script: loads the new build once, and the next error doesn’t loop', async () => {
    serverSends(html('/assets/index-NEW.js'))
    expect(await reloadIfNewBuild('/assets/index-OLD.js')).toBe(true)
    expect(reload).toHaveBeenCalledTimes(1)
    expect(await reloadIfNewBuild('/assets/index-OLD.js')).toBe(false)
    expect(reload).toHaveBeenCalledTimes(1)
  })

  test('the same build, no entry (dev), an error page in front, a failed answer or offline: no reload', async () => {
    serverSends(html('/assets/index-OLD.js'))
    expect(await reloadIfNewBuild('/assets/index-OLD.js')).toBe(false)
    expect(await reloadIfNewBuild(null)).toBe(false)
    serverSends('<html><body>Bad gateway</body></html>')
    expect(await reloadIfNewBuild('/assets/index-OLD.js')).toBe(false)
    serverSends(html('/assets/index-NEW.js'), 503)
    expect(await reloadIfNewBuild('/assets/index-OLD.js')).toBe(false)
    Object.assign(globalThis, { fetch: mock(() => Promise.reject(new TypeError('offline'))) })
    expect(await reloadIfNewBuild('/assets/index-OLD.js')).toBe(false)
    expect(reload).not.toHaveBeenCalled()
  })
})
