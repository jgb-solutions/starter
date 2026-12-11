import { expect, test } from 'bun:test'
import { changedRoutes, routeChunkHashes, routeIdOf } from './route-chunks'

test('route ids follow TanStack file routes', () => {
  expect(routeIdOf('/app/src/routes/index.tsx?tsr-split=component')).toBe('/')
  expect(routeIdOf('/app/src/routes/privacy.tsx')).toBe('/privacy')
  expect(routeIdOf('/app/src/routes/things/$id.tsx?tsr-split=component')).toBe('/things/$id')
  expect(routeIdOf('/app/src/routes/things.$id.tsx')).toBe('/things/$id')
  expect(routeIdOf('/app/src/routes/_layout/about.tsx')).toBe('/about')
  expect(routeIdOf('/app/src/routes/{-$locale}/privacy.tsx')).toBe('/{-$locale}/privacy')
  expect(routeIdOf('/app/src/routes/{-$locale}/index.tsx')).toBe('/{-$locale}')
  expect(routeIdOf('/app/src/routes/{-$locale}/route.tsx')).toBe('/{-$locale}')
  expect(routeIdOf('/app/src/routes/sitemap[.]xml.ts')).toBe('/sitemap.xml')
  expect(routeIdOf('/app/src/routes/__root.tsx')).toBeNull()
  expect(routeIdOf('/app/src/components/Layout.tsx')).toBeNull()
})

const bundle = (privacyChunk: string, entry = 'main-1.js') => [
  { fileName: entry, isEntry: true, imports: ['react-1.js'], facadeModuleId: '/app/src/client.tsx' },
  { fileName: 'react-1.js', isEntry: false, imports: [], facadeModuleId: null },
  {
    fileName: 'index-1.js',
    isEntry: false,
    imports: ['react-1.js', 'share-1.js'],
    facadeModuleId: '/app/src/routes/index.tsx?tsr-split=component',
  },
  { fileName: 'share-1.js', isEntry: false, imports: [], facadeModuleId: null },
  { fileName: privacyChunk, isEntry: false, imports: ['react-1.js'], facadeModuleId: '/app/src/routes/privacy.tsx?tsr-split=component' },
]

test('only the route whose own code changed is reported', () => {
  const before = routeChunkHashes(bundle('privacy-1.js'))
  const after = routeChunkHashes(bundle('privacy-2.js', 'main-2.js'))
  expect(Object.keys(before)).toEqual(['/', '/privacy'])
  // The entry changed too, but every page loads it: no purge for it.
  expect(changedRoutes(before, after)).toEqual(['/privacy'])
  expect(changedRoutes(before, before)).toEqual([])
  expect(changedRoutes(before, { ...before, '/new': 'x' })).toEqual(['/new'])
})
