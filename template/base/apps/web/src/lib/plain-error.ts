/** What a browser hears of a server function's unexpected error (src/start.ts). Pages show their own words for it, in their language. */
export const UNEXPECTED = 'Something went wrong.'

/** The words for a failed call: the server's when they were written for the person, `otherwise` for all the rest. */
export const wordsOf = (error: unknown, otherwise: string): string =>
  error instanceof Error && error.message !== UNEXPECTED ? error.message : otherwise
