import { oc } from '@orpc/contract'
import * as z from 'zod'

/** An outside source answered with an error status: kept, so the app's limits and cooldowns still see it. */
const UPSTREAM = { data: z.object({ status: z.number().int(), retryAfter: z.string().nullable() }) }

/** The source answered 200 but not in the shape the app reads (a maintenance page, a changed API). */
const BAD_ANSWER = { data: z.object({ issues: z.string() }) }

/** The procedure's Cloudflare binding isn't in the Worker's cloudflare.config.ts yet (its name is in `binding`). */
const NOT_SET_UP = { data: z.object({ binding: z.string() }) }

/** Every procedure starts from here, so callers get every error typed. */
export const base = oc.errors({ UPSTREAM, BAD_ANSWER, NOT_SET_UP })
