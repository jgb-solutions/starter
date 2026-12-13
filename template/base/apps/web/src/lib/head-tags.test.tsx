import { describe, expect, test } from 'bun:test'
import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  HeadContent,
  Outlet,
  RouterProvider,
} from '@tanstack/react-router'
import { renderToString } from 'react-dom/server'

/**
 * TanStack Router's HeadContent keeps one meta tag per name or property, the deepest route's. The bun patch
 * (patches/README.md) exempts og:locale:alternate, an Open Graph array: a page names every other language.
 * Everything else keeps the dedupe, so a page's own og:image still replaces the layout's.
 */
async function headOf(): Promise<string> {
  const root = createRootRoute({
    head: () => ({ meta: [{ property: 'og:image', content: 'layout.png' }] }),
    component: () => (
      <>
        <HeadContent />
        <Outlet />
      </>
    ),
  })
  const page = createRoute({
    getParentRoute: () => root,
    path: '/',
    head: () => ({
      meta: [
        { property: 'og:image', content: 'page.png' },
        { property: 'og:locale', content: 'fr_FR' },
        { property: 'og:locale:alternate', content: 'en_US' },
        { property: 'og:locale:alternate', content: 'es_ES' },
      ],
    }),
  })
  const router = createRouter({
    routeTree: root.addChildren([page]),
    history: createMemoryHistory({ initialEntries: ['/'] }),
    isServer: true,
  })
  await router.load()
  return renderToString(<RouterProvider router={router} />)
}

const contents = (html: string, property: string) =>
  [...html.matchAll(new RegExp(`<meta property="${property}" content="([^"]*)"`, 'g'))].map((m) => m[1]).sort()

describe('head meta tags', () => {
  test('every og:locale:alternate is kept', async () => {
    expect(contents(await headOf(), 'og:locale:alternate')).toEqual(['en_US', 'es_ES'])
  })

  test('other properties keep one tag, the page’s own', async () => {
    const html = await headOf()
    expect(contents(html, 'og:image')).toEqual(['page.png'])
    expect(contents(html, 'og:locale')).toEqual(['fr_FR'])
  })
})
