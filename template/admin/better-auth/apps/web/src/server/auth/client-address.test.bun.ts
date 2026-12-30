import { describe, expect, test } from 'bun:test'
import { hostAddress } from './client-address'

const from = (headers: Record<string, string>, peer: string | undefined) => hostAddress(new Headers(headers), peer)
const FORGED = { 'cf-connecting-ip': '198.51.100.9', 'x-forwarded-for': '198.51.100.8', 'x-real-ip': '198.51.100.7' }

describe('whose address a request is, on your own server', () => {
  test('a connection straight from the internet is its own address, whatever the headers say', () => {
    expect(from(FORGED, '203.0.113.5')).toBe('203.0.113.5')
    expect(from(FORGED, '::ffff:203.0.113.5')).toBe('203.0.113.5')
  })

  test('behind the proxy, only the address the proxy wrote last counts', () => {
    expect(from({ 'x-forwarded-for': '198.51.100.8, 203.0.113.5', 'cf-connecting-ip': '198.51.100.9' }, '172.18.0.2')).toBe('203.0.113.5')
  })

  test('CF-Connecting-IP is believed only from Cloudflare', () => {
    const behind = { 'x-forwarded-for': '162.158.1.1', 'cf-connecting-ip': '203.0.113.5' }
    expect(from(behind, '10.0.0.2')).toBe('203.0.113.5')
    expect(from({ 'cf-connecting-ip': '2001:db8::5' }, '2606:4700::1')).toBe('2001:db8::5')
  })

  test('nothing but addresses, and none without a connection', () => {
    expect(from({ 'x-forwarded-for': 'me' }, '127.0.0.1')).toBe('127.0.0.1')
    expect(from(FORGED, undefined)).toBeNull()
  })
})
