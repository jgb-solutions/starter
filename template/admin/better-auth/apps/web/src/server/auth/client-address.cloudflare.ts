/**
 * The visitor's address on Cloudflare Workers: CF-Connecting-IP, which Cloudflare sets on every request
 * and a visitor can't. No other header is read.
 */
export const hostAddress: (headers: Headers, peer: string | undefined) => string | null = (headers) => headers.get('cf-connecting-ip')
