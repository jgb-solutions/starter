import { ValidationError } from './errors'

/** The part of a Zod schema `validate` uses (so this file doesn't depend on Zod itself). */
type Schema<T> = {
  safeParse(input: unknown): { success: true; data: T } | { success: false; error: { issues: { message: string }[] } }
}

/** A server function validator from a shared schema: bad input becomes a ValidationError (400). */
export function validate<T>(schema: Schema<T>) {
  return (input: unknown): T => {
    const parsed = schema.safeParse(input)
    if (!parsed.success) throw new ValidationError(parsed.error.issues[0]?.message ?? 'Invalid input.')
    return parsed.data
  }
}
