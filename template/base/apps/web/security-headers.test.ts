import { describe, expect, it } from 'bun:test'
import { newNonce, securityHeaders } from './security-headers'

const scriptSrc = (csp: string) => /(?:^|; )script-src ([^;]*)/.exec(csp)?.[1] ?? ''

describe('securityHeaders', () => {
  it('blocks framing and content sniffing', () => {
    const headers = securityHeaders()
    expect(headers['X-Frame-Options']).toBe('DENY')
    expect(headers['X-Content-Type-Options']).toBe('nosniff')
  })

  it('adds extra sources to a directive without dropping the base ones', () => {
    const csp = securityHeaders({ 'connect-src': ['https://example.com'] })['Content-Security-Policy']
    expect(csp).toContain("connect-src 'self' https://example.com")
    expect(csp).toContain("default-src 'self'")
  })

  it('with a nonce, scripts need it: strict-dynamic, no eval, old browsers’ fallbacks last', () => {
    const nonce = newNonce()
    const csp = securityHeaders({ 'script-src': ['https://static.cloudflareinsights.com'] }, { nonce })['Content-Security-Policy']
    expect(scriptSrc(csp)).toBe(`'nonce-${nonce}' 'strict-dynamic' 'self' https: 'unsafe-inline' https://static.cloudflareinsights.com`)
    expect(csp).not.toContain('unsafe-eval')
    expect(csp).toContain("object-src 'none'")
    expect(csp).toContain("base-uri 'self'")
  })

  it('makes a fresh, well-formed nonce every time', () => {
    const nonces = new Set(Array.from({ length: 100 }, newNonce))
    expect(nonces.size).toBe(100)
    for (const nonce of nonces) expect(nonce).toMatch(/^[A-Za-z0-9+/]{22}==$/)
  })

  it('refuses a nonce that could break out of the header', () => {
    expect(() => securityHeaders({}, { nonce: "x' 'unsafe-eval" })).toThrow()
    expect(() => securityHeaders({}, { nonce: 'abc;script-src *' })).toThrow()
  })
})
