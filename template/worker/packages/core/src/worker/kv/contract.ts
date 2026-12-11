import * as z from 'zod'
import { base } from '../base'

/** A key: letters, digits and `_ : . / -`, at most 512 bytes (KV's own limit). */
const Key = z.string().regex(/^[\w:./-]{1,512}$/)

/**
 * Workers KV through the Worker's `KV` binding: small values read often, written rarely (settings,
 * flags, cached answers). An example of a Cloudflare service as procedures; the binding is added to
 * apps/worker/cloudflare.config.ts only when the app uses it.
 */
export const kvContract = {
  /** The value, or null when the key isn't there. */
  get: base.input(z.strictObject({ key: Key })).output(z.object({ value: z.string().nullable() })),
  /** Writes a value (at most 1 MB here), kept for `ttl` seconds when given (60 at least, KV's minimum). */
  put: base
    .input(z.strictObject({ key: Key, value: z.string().max(1_000_000), ttl: z.number().int().min(60).optional() }))
    .output(z.object({ ok: z.literal(true) })),
}
