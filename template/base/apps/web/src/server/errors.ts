/** An error caused by bad input. The API answers 400 with its message; other errors answer 500. */
export class ValidationError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'ValidationError'
  }
}
