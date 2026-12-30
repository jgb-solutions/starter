import { env } from 'cloudflare:workers'
import type { Probe } from '../health'

/** Nothing beyond the database to probe on Workers: bindings don't go down on their own. */
export const platformProbes: Record<string, Probe> = {}

/** A string setting from the Worker's env, or undefined (secrets aren't in the generated types). */
function setting(name: string): string | undefined {
  const value: unknown = Reflect.get(env, name)
  return typeof value === 'string' && value ? value : undefined
}

/**
 * HEALTH_TOKEN (a Worker secret) unlocks the detail; the release is this Worker version's id. The
 * public commit is written into the build (vite.config.ts), from Workers Builds.
 */
export const healthSettings = () => {
  const metadata: unknown = Reflect.get(env, 'CF_VERSION_METADATA')
  const id: unknown = metadata && typeof metadata === 'object' ? Reflect.get(metadata, 'id') : undefined
  const commit: unknown = import.meta.env.BUILD_COMMIT
  return {
    token: setting('HEALTH_TOKEN'),
    version: typeof id === 'string' ? id : null,
    commit: typeof commit === 'string' && commit ? commit : null,
  }
}
