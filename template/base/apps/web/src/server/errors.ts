import { isExpected } from '@jgb-solutions/kit/orpc'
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

/** Whether an error is a fault of ours, to look into, and not an answer the caller has to act on. */
export const isFault = (error: unknown): boolean => !(error instanceof ForThePerson || isExpected(error))

/** What a browser hears of an error: our own words for bad input or a refusal, one plain sentence for all the rest. */
export const forThePage = (error: unknown): unknown => (isFault(error) ? new Error(UNEXPECTED) : error)
