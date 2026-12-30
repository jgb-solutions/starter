import { ORPCError } from '@orpc/server'
import { UNEXPECTED } from '@/lib/plain-error'

/** An error whose message was written for the person on the page. Every other message stays on the server. */
class ForThePerson extends Error {}

/** An error caused by bad input. The API answers 400 with its message; other errors answer 500. */
export class ValidationError extends ForThePerson {
  constructor(message: string) {
    super(message)
    this.name = 'ValidationError'
  }
}

/** The API's errors that are part of normal use (bad input, missing data…), not worth logging. */
const EXPECTED = new Set(['BAD_REQUEST', 'UNAUTHORIZED', 'FORBIDDEN', 'NOT_FOUND', 'TOO_MANY_REQUESTS'])
const isRefusal = (error: unknown) => error instanceof ORPCError && EXPECTED.has(error.code)

/** Whether an error is a fault of ours, to look into, and not an answer the caller has to act on. */
export const isFault = (error: unknown): boolean => !(error instanceof ForThePerson || isRefusal(error))

/** What a browser hears of an error: our own words for bad input or a refusal, one plain sentence for all the rest. */
export const forThePage = (error: unknown): unknown => (isFault(error) ? new Error(UNEXPECTED) : error)

/** An error's message, without the values a failed query was asked with (src/db/index.ts takes them out already). */
export const messageOf = (error: Error): string => error.message.replace(/\nparams: [^]*$/, '')

/**
 * An error for the log, as text: what it is, where it happened, and what caused it. Never the error itself: the fields on it (an input that
 * didn't pass, a whole answer) can hold what people gave us.
 */
export function forTheLog(error: unknown, depth = 4): string {
  if (!(error instanceof Error)) return typeof error === 'string' ? error : `a thrown ${typeof error}`
  const code = 'code' in error && typeof error.code === 'string' ? ` (${error.code})` : ''
  const where = (error.stack ?? '').split('\n').filter((line) => /^\s+at /.test(line))
  const cause = error.cause === undefined || depth === 0 ? [] : [`because of ${forTheLog(error.cause, depth - 1)}`]
  return [`${error.name}${code}: ${messageOf(error)}`, ...where, ...cause].join('\n')
}
