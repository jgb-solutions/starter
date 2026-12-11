import { beforeEach, describe, expect, mock, test } from 'bun:test'
import { loadOptional, reloadOnMissingBuildFile } from './new-build'

/** Vite's own wrapper around every dynamic import in the build (vite 8, `__vitePreload`). */
function vitePreload<T>(load: () => Promise<T>): Promise<T | undefined> {
  function handlePreloadError(err: unknown): undefined {
    const event = Object.assign(new Event('vite:preloadError', { cancelable: true }), { payload: err })
    window.dispatchEvent(event)
    if (!event.defaultPrevented) throw err
    return undefined
  }
  return Promise.resolve().then(() => load().catch(handlePreloadError))
}

const blocked = () =>
  vitePreload<{ start: () => string }>(() => Promise.reject(new TypeError('Failed to fetch dynamically imported module')))
const loaded = () => vitePreload(() => Promise.resolve({ start: () => 'started' }))
const nextTask = () => new Promise((resolve) => setTimeout(resolve, 5))

let reload = mock(() => {})
let storage = new Map<string, string>()

beforeEach(() => {
  reload = mock(() => {})
  storage = new Map()
  const page = Object.assign(new EventTarget(), {
    location: { pathname: '/album/x-1', search: '', hash: '', reload, assign: mock(() => {}) },
  })
  Object.assign(globalThis, {
    window: page,
    sessionStorage: {
      getItem: (key: string) => storage.get(key) ?? null,
      setItem: (key: string, value: string) => storage.set(key, value),
    },
  })
  reloadOnMissingBuildFile()
})

describe('a failed import', () => {
  test('optional code an ad blocker blocks is skipped: no reload, no error, no marker', async () => {
    expect(await loadOptional(blocked)).toBeNull()
    await nextTask()
    expect(reload).not.toHaveBeenCalled()
    expect(storage.size).toBe(0)
  })

  test('optional code that loads is returned', async () => {
    expect((await loadOptional(loaded))?.start()).toBe('started')
  })

  test('page code from an older build still loads the new build, and writes the marker', async () => {
    expect(await blocked()).toBeUndefined()
    await nextTask()
    expect(reload).toHaveBeenCalledTimes(1)
    expect(storage.has('app:loaded-new-build')).toBe(true)
  })

  test('both at once: one reload, for the page code', async () => {
    await Promise.all([loadOptional(blocked), blocked()])
    await nextTask()
    expect(reload).toHaveBeenCalledTimes(1)
  })

  test('within a minute of a reload, optional code is still skipped without an error', async () => {
    storage.set('app:loaded-new-build', String(Date.now()))
    expect(await loadOptional(blocked)).toBeNull()
    await nextTask()
    expect(reload).not.toHaveBeenCalled()
  })
})
