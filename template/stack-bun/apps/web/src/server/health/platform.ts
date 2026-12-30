import { redis } from '@/platform/redis'
import type { Probe } from '../health'

/** Dragonfly (optional: without it pages are slower, not broken). */
export const platformProbes: Record<string, Probe> = {
  dragonfly: async () => {
    if ((await redis.send('PING', [])) !== 'PONG') throw new Error('no PONG')
  },
}

/** HEALTH_TOKEN unlocks the detail; the release and the public commit are the image's (GIT_SHA). */
export const healthSettings = () => ({
  token: process.env.HEALTH_TOKEN || undefined,
  version: process.env.GIT_SHA || null,
  commit: process.env.GIT_SHA || null,
})
