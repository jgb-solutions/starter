/**
 * How a stopping container ends. On a deploy the old container
 * gets SIGTERM. Nitro's server (srvx) used to close its listener at that very moment, while the
 * process lived on (cron timers, the Dragonfly client) until Docker killed it (exit 137); requests
 * still routed to it got 502/504. One app counted 494 visitor 5xx in one day of deploys.
 *
 * Now, on the first SIGTERM or SIGINT:
 * 1. the cron jobs stop, so no new work starts;
 * 2. the server keeps answering for `serveFor` (5 s), while the proxy moves traffic to the new
 *    container;
 * 3. srvx's own handlers run (no new connections; the requests in flight finish), and the jobs
 *    already running get the same time to finish;
 * 4. the connections registered with `onShutdown` close (SQLite checkpoints its WAL, Dragonfly
 *    hangs up);
 * 5. the process exits 0, at most `exitAfter` (12 s) after the signal, inside the 25 s stop grace
 *    period (Dokploy's Swarm settings, docker-compose.yml).
 */

export type ShutdownSteps = {
  stopJobs: () => void
  /** srvx's own SIGTERM handlers (close the listener and drain), run after `serveFor`. */
  handOver: () => Promise<void>
  /** The jobs running now: the shutdown waits for them alongside the drain. */
  running: () => Promise<unknown>[]
  /** Closes connections and files, in order (`onShutdown`). */
  close: () => Promise<void>
  sleep: (ms: number) => Promise<void>
  exit: (code: number) => void
  log: (message: string) => void
  serveFor: number
  exitAfter: number
}

const message = (error: unknown) => (error instanceof Error ? error.message : String(error))

/** The shutdown, run once whatever the number of signals. */
export function createShutdown(steps: ShutdownSteps): (signal: string) => Promise<void> {
  let started = false
  return async (signal) => {
    if (started) return
    started = true
    steps.log(`shutdown: ${signal}; jobs stopped, serving ${steps.serveFor / 1000} s more, then draining`)
    try {
      steps.stopJobs()
    } catch (error) {
      steps.log(`shutdown: stopping jobs failed (${message(error)})`)
    }
    // Whatever happens below, the process is gone by `exitAfter`.
    const deadline = steps.sleep(steps.exitAfter).then(() => 'timed out' as const)
    await steps.sleep(steps.serveFor)
    const drain = Promise.allSettled([steps.handOver(), ...steps.running()]).then(() => 'finished' as const)
    const drained = await Promise.race([drain, deadline])
    steps.log(`shutdown: requests and jobs ${drained}; closing connections`)
    await Promise.race([steps.close().catch((error: unknown) => steps.log(`shutdown: closing failed (${message(error)})`)), deadline])
    steps.log('shutdown: exiting')
    steps.exit(0)
  }
}

type Signal = 'SIGTERM' | 'SIGINT'
type Listener = (...args: unknown[]) => unknown
type SignalProcess = {
  listeners: (signal: Signal) => Listener[]
  removeListener: (signal: Signal, listener: Listener) => unknown
  on: (signal: Signal, listener: Listener) => unknown
}

/**
 * Makes `shutdown` the only SIGTERM/SIGINT handler and keeps the others (srvx's) for its hand-over
 * step. srvx registers its handlers when it starts listening, which may be after this module loads,
 * so the server calls this again later (on a timer and on the first request); each call adopts the
 * handlers added since.
 */
export function signalTakeover(proc: SignalProcess, build: (handOver: () => Promise<void>) => (signal: string) => Promise<void>) {
  const adopted = new Set<Listener>()
  const handOver = async () => {
    await Promise.allSettled([...adopted].map(async (listener) => listener('SIGTERM')))
  }
  const shutdown = build(handOver)
  const ours: Listener = (signal) => void shutdown(String(signal))
  for (const signal of ['SIGTERM', 'SIGINT'] as const) proc.on(signal, ours)
  return function adopt(): void {
    for (const signal of ['SIGTERM', 'SIGINT'] as const) {
      for (const listener of proc.listeners(signal)) {
        if (listener === ours) continue
        proc.removeListener(signal, listener)
        adopted.add(listener)
      }
    }
  }
}

const closers: Array<{ label: string; close: () => unknown }> = []

/** Registers a connection or file to close when the container stops (the database, Dragonfly). */
export function onShutdown(label: string, close: () => unknown): void {
  closers.push({ label, close })
}

/** Closes everything registered, in order; one failing doesn't stop the rest. */
export async function closeAll(log: (message: string) => void): Promise<void> {
  for (const { label, close } of closers) {
    try {
      await close()
    } catch (error) {
      log(`shutdown: closing ${label} failed (${message(error)})`)
    }
  }
}

/** Tracks the jobs running now, for the shutdown to wait on. */
export function jobTracker() {
  const running = new Set<Promise<unknown>>()
  return {
    track<T>(job: Promise<T>): Promise<T> {
      running.add(job)
      void job.then(
        () => running.delete(job),
        () => running.delete(job),
      )
      return job
    },
    running: () => [...running],
  }
}
