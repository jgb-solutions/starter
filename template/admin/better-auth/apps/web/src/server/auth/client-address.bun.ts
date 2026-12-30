import { BlockList, isIP } from 'node:net'

/**
 * The visitor's address on your own server. Only what can't be forged counts:
 *
 * - The connection itself comes from the internet: that is the visitor, whatever the headers say.
 * - It comes from a private network (the proxy in front, Traefik with Dokploy): the last address in
 *   X-Forwarded-For, the one that proxy wrote.
 * - And when that address is one of Cloudflare's (the site is behind it): CF-Connecting-IP. From any
 *   other address the header is a visitor's own, and is ignored.
 */

function networks(list: readonly string[]) {
  const block = new BlockList()
  for (const range of list) {
    const [address = '', bits] = range.split('/')
    block.addSubnet(address, Number(bits), address.includes(':') ? 'ipv6' : 'ipv4')
  }
  return block
}

const PRIVATE = networks(['10.0.0.0/8', '172.16.0.0/12', '192.168.0.0/16', '127.0.0.0/8', '::1/128', 'fc00::/7'])

/** https://www.cloudflare.com/ips/ */
const CLOUDFLARE = networks([
  '173.245.48.0/20',
  '103.21.244.0/22',
  '103.22.200.0/22',
  '103.31.4.0/22',
  '141.101.64.0/18',
  '108.162.192.0/18',
  '190.93.240.0/20',
  '188.114.96.0/20',
  '197.234.240.0/22',
  '198.41.128.0/17',
  '162.158.0.0/15',
  '104.16.0.0/13',
  '104.24.0.0/14',
  '172.64.0.0/13',
  '131.0.72.0/22',
  '2400:cb00::/32',
  '2606:4700::/32',
  '2803:f800::/32',
  '2405:b500::/32',
  '2405:8100::/32',
  '2a06:98c0::/29',
  '2c0f:f248::/32',
])

/** An address, an IPv4-mapped one as IPv4; null for anything else. */
function address(value: string | null | undefined): string | null {
  const text = value?.trim().replace(/^::ffff:(?=\d+\.)/i, '')
  return text && isIP(text) ? text : null
}

const within = (block: BlockList, ip: string) => block.check(ip, isIP(ip) === 6 ? 'ipv6' : 'ipv4')

export function hostAddress(headers: Headers, peer: string | undefined): string | null {
  const connection = address(peer)
  if (!connection) return null
  if (!within(PRIVATE, connection)) return forwarded(headers, connection)
  return forwarded(headers, address(headers.get('x-forwarded-for')?.split(',').at(-1)) ?? connection)
}

/** `from` sent the request: when it is Cloudflare, the visitor is the one Cloudflare names. */
function forwarded(headers: Headers, from: string): string {
  return within(CLOUDFLARE, from) ? (address(headers.get('cf-connecting-ip')) ?? from) : from
}
