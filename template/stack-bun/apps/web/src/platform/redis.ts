/**
 * Dragonfly (Redis protocol, REDIS_URL) for caches, rate limits and queues, as production apps use it.
 * Commands fail at once while it's unreachable (no offline queue), and `soft()` turns a failure into
 * a cache miss or an open limit: the site serves without Dragonfly, only slower.
 * Dragonfly runs without eviction (`--cache_mode=false`), so **every cache key needs a TTL** (`EX`, or
 * `expire` as below); a key without one stays until it's deleted.
 */
export const redis = new Bun.RedisClient(process.env.REDIS_URL ?? 'redis://127.0.0.1:6379', {
  connectionTimeout: 2000,
  enableOfflineQueue: false,
  autoReconnect: true,
})

let lastWarning = 0
let reconnecting = false

/** Runs a Dragonfly command, or returns `fallback` when Dragonfly is unavailable (logged once a minute). */
export async function soft<T>(label: string, command: () => Promise<T>, fallback: T): Promise<T> {
  try {
    return await command()
  } catch (error) {
    if (Date.now() - lastWarning > 60_000) {
      lastWarning = Date.now()
      console.error('dragonfly unavailable, serving without it:', label, error instanceof Error ? error.message : error)
    }
    if (!redis.connected && !reconnecting) {
      reconnecting = true
      redis
        .connect()
        .catch(() => undefined)
        .finally(() => (reconnecting = false))
    }
    return fallback
  }
}

/** A fixed window per key: true while under `limit` calls per `period` seconds. Fails open. */
export async function underLimit(name: string, key: string, limit: number, period: number): Promise<boolean> {
  const counter = `limit:${name}:${key}:${Math.floor(Date.now() / 1000 / period)}`
  const count = await soft(
    'rate limit',
    async () => {
      const value = await redis.incr(counter)
      if (value === 1) await redis.expire(counter, period)
      return value
    },
    0,
  )
  return count <= limit
}
