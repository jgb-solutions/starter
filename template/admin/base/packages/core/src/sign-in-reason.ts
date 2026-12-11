/**
 * Why a visitor was sent to sign in ("if a user clicks on something that requires
 * them to be signed in, just redirecting them is not enough. There should be a flash message that tells
 * them why"). The reason travels in the sign-in URL (`?reason=account`), checked against this list, so
 * a link can't put its own words on the page. Its wording is in ./sign-in-text.ts.
 *
 * Add the project's own reasons here (favorite, follow, home, library, account). Zod-free and
 * tiny: route config uses it, and that ships to every visitor.
 */
export const SIGN_IN_REASONS = ['account', 'admin'] as const
export type SignInReason = (typeof SIGN_IN_REASONS)[number]

export function signInReason(value: unknown): SignInReason | undefined {
  return SIGN_IN_REASONS.find((r) => r === value)
}
