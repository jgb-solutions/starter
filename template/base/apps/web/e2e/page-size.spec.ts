import { PAGES } from './pages'
import { expect, test } from './fixtures'

/**
 * What a page sends before any script runs: the HTML, and inside it the loader data the router
 * hands to the browser (the largest inline script). Lists that send whole records (every field,
 * every nested array) blow both up: one app's home page was 245 KB, 100 KB of it nested arrays
 * (docs/LESSONS.md, "Lists"). Send what a card shows; the detail page loads the rest.
 */
const LIMIT_KB = { html: 100, loaderData: 30 }

for (const path of PAGES) {
  test(`${path} stays small: HTML and loader data`, async ({ request }) => {
    const html = await (await request.get(path)).text()
    const htmlKb = new TextEncoder().encode(html).length / 1024
    expect(htmlKb, `${path} HTML in KB`).toBeLessThan(LIMIT_KB.html)

    const inline = [...html.matchAll(/<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/g)].map((match) => match[1] ?? '')
    const largestKb = Math.max(0, ...inline.map((code) => new TextEncoder().encode(code).length / 1024))
    expect(largestKb, `${path} largest inline script (loader data) in KB`).toBeLessThan(LIMIT_KB.loaderData)
  })
}
