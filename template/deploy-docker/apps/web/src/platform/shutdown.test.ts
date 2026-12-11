import { expect, test } from 'bun:test'
import { closeAll, createShutdown, jobTracker, onShutdown, signalTakeover, type ShutdownSteps } from './shutdown'

/** Steps that record what happened, with a fake clock: `sleep` resolves when `tick` passes its time. */
function harness(overrides: Partial<ShutdownSteps> = {}) {
  const events: string[] = []
  let now = 0
  const timers: Array<{ at: number; resolve: () => void }> = []
  const steps: ShutdownSteps = {
    stopJobs: () => events.push('stop jobs'),
    handOver: async () => void events.push('hand over'),
    running: () => [],
    close: async () => void events.push('close'),
    sleep: (ms) => new Promise<void>((resolve) => timers.push({ at: now + ms, resolve })),
    exit: (code) => events.push(`exit ${code}`),
    log: () => undefined,
    serveFor: 5000,
    exitAfter: 12_000,
    ...overrides,
  }
  const tick = async (ms: number) => {
    now += ms
    for (const timer of timers.filter((t) => t.at <= now)) timer.resolve()
    for (let i = 0; i < 50; i++) await Promise.resolve()
  }
  return { steps, events, tick }
}

test('stops the jobs at once, keeps serving, then drains, closes and exits 0', async () => {
  const { steps, events, tick } = harness()
  const done = createShutdown(steps)('SIGTERM')
  await tick(0)
  expect(events).toEqual(['stop jobs'])
  await tick(4999)
  expect(events).toEqual(['stop jobs'])
  await tick(1)
  await done
  expect(events).toEqual(['stop jobs', 'hand over', 'close', 'exit 0'])
})

test('waits for running jobs, but never past the deadline', async () => {
  const forever = new Promise(() => undefined)
  const { steps, events, tick } = harness({ running: () => [forever] })
  const done = createShutdown(steps)('SIGTERM')
  await tick(5000)
  expect(events).toEqual(['stop jobs', 'hand over'])
  await tick(7000)
  await done
  expect(events).toEqual(['stop jobs', 'hand over', 'close', 'exit 0'])
})

test('a second signal does nothing; a failing step still exits 0', async () => {
  const { steps, events, tick } = harness({
    stopJobs: () => {
      throw new Error('boom')
    },
    close: () => Promise.reject(new Error('boom')),
  })
  const shutdown = createShutdown(steps)
  const done = shutdown('SIGTERM')
  await shutdown('SIGINT')
  await tick(5000)
  await done
  expect(events).toEqual(['hand over', 'exit 0'])
})

test('signalTakeover keeps only its own handler and hands the others over later', async () => {
  const listeners = new Map<string, Array<(...args: unknown[]) => unknown>>()
  const proc = {
    listeners: (s: string) => [...(listeners.get(s) ?? [])],
    removeListener: (s: string, l: (...args: unknown[]) => unknown) =>
      listeners.set(
        s,
        (listeners.get(s) ?? []).filter((x) => x !== l),
      ),
    on: (s: string, l: (...args: unknown[]) => unknown) => listeners.set(s, [...(listeners.get(s) ?? []), l]),
  }
  const calls: string[] = []
  let handOver: (() => Promise<void>) | undefined
  const adopt = signalTakeover(proc, (h) => {
    handOver = h
    return async (signal) => void calls.push(`shutdown ${signal}`)
  })
  // srvx registers after the module loaded.
  proc.on('SIGTERM', () => calls.push('srvx'))
  adopt()
  expect(listeners.get('SIGTERM')).toHaveLength(1)
  for (const listener of listeners.get('SIGTERM') ?? []) listener('SIGTERM')
  expect(calls).toEqual(['shutdown SIGTERM'])
  await handOver?.()
  expect(calls).toEqual(['shutdown SIGTERM', 'srvx'])
})

test('closeAll closes in order and carries on past a failure', async () => {
  const closed: string[] = []
  onShutdown('first', () => {
    throw new Error('boom')
  })
  onShutdown('second', async () => void closed.push('second'))
  const logged: string[] = []
  await closeAll((line) => logged.push(line))
  expect(closed).toEqual(['second'])
  expect(logged).toEqual(['shutdown: closing first failed (boom)'])
})

test('jobTracker lists jobs until they settle', async () => {
  const jobs = jobTracker()
  let finish = () => undefined as void
  const job = jobs.track(new Promise<void>((resolve) => (finish = resolve)))
  expect(jobs.running()).toHaveLength(1)
  finish()
  await job
  await Promise.resolve()
  expect(jobs.running()).toHaveLength(0)
})
