import { describe, expect, it } from 'bun:test'
import { sizedImage } from './image'

describe('sizedImage', () => {
  it('asks the proxy for a WebP at the box size, and twice that for sharp screens', () => {
    const image = sizedImage('https://example.com/poster.jpg?v=2', { width: 160, height: 240 })
    expect(image.width).toBe(160)
    expect(image.height).toBe(240)
    const one = new URL(image.src)
    expect(one.origin).toBe('https://wsrv.nl')
    expect(Object.fromEntries(one.searchParams)).toEqual({
      url: 'https://example.com/poster.jpg?v=2',
      w: '160',
      h: '240',
      fit: 'cover',
      output: 'webp',
      q: '75',
    })
    const [first, second] = image.srcSet!.split(', ')
    expect(first).toBe(`${image.src} 1x`)
    expect(new URL(second!.replace(/ 2x$/, '')).searchParams.get('dpr')).toBe('2')
  })

  it('rounds the box and leaves our own files alone', () => {
    expect(sizedImage('/share/home.png', { width: 63.6, height: 64.2 })).toEqual({ src: '/share/home.png', width: 64, height: 64 })
  })
})
