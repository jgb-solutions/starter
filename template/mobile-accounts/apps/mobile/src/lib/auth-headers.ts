/**
 * The bridge between the RPC client and the session: rpc.ts sends `authHeaders()` with every call,
 * and auth.ts points it at the signed-in session's `Authorization: Bearer` token. Kept apart so the
 * two modules don't import each other.
 */
let current: () => Record<string, string> = () => ({})

/** The headers for the next RPC call: the session's token when signed in, none otherwise. */
export const authHeaders = (): Record<string, string> => current()

/** Called once, by auth.ts. */
export function setAuthHeaders(source: () => Record<string, string>) {
  current = source
}
