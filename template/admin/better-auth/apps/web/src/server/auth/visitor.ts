import { hostAddress } from './client-address'

/**
 * Who a request comes from, for Better Auth and the try counter. The host's answer (./client-address.ts)
 * goes into a header of our own, and whatever a visitor sent under that name is removed first.
 */
export const ADDRESS_HEADER = 'x-visitor-address'
/** An E2E test's stand-in address. Read only on the E2E test server, which authSettings refuses on a public one. */
export const TEST_ADDRESS_HEADER = 'x-e2e-address'

export function asVisitor(headers: Headers, peer: string | undefined): { headers: Headers; marked: boolean; address: string | null } {
  const test = process.env.E2E === '1' ? headers.get(TEST_ADDRESS_HEADER) : null
  const address = test ?? hostAddress(headers, peer)
  const stamped = new Headers(headers)
  stamped.delete(ADDRESS_HEADER)
  if (address) stamped.set(ADDRESS_HEADER, address)
  return { headers: stamped, marked: test !== null, address }
}
