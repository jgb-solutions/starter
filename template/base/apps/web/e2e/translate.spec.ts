import { type Page } from '@playwright/test'
import { expect, open, test } from './fixtures'
import { PAGES } from './pages'

/**
 * Pages translated by the browser (seen in a real app): Chrome's Translate swaps each text node
 * for its own <font><font>…</font></font>. When React then inserts or removes an element beside a
 * text node it rendered, that node is no longer in the page and React throws "NotFoundError:
 * Failed to execute 'insertBefore' (or 'removeChild') on 'Node'", and the error page shows. Keep text
 * that sits beside changing elements in its own element (see LESSONS.md, "Accessibility and quality").
 * Add the interactions of new pages here: anything that swaps an icon, a status or a message.
 */
async function translate(page: Page) {
  // Like Chrome, translate after the page has loaded (before hydration it would only cause a
  // hydration mismatch), then again whenever React adds text.
  await page.evaluate(() => {
    const run = (root: Node) => {
      const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT)
      const nodes: Text[] = []
      while (walker.nextNode()) {
        const node = walker.currentNode as Text
        const parent = node.parentElement
        if (!node.nodeValue?.trim() || !parent || ['FONT', 'SCRIPT', 'STYLE', 'TITLE'].includes(parent.tagName)) continue
        nodes.push(node)
      }
      for (const node of nodes) {
        const outer = document.createElement('font')
        const inner = document.createElement('font')
        inner.textContent = node.nodeValue
        outer.appendChild(inner)
        node.parentNode?.replaceChild(outer, node)
      }
    }
    run(document.body)
    new MutationObserver(() => run(document.body)).observe(document.body, { subtree: true, childList: true, characterData: true })
  })
}

function watchErrors(page: Page) {
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('console', (message) => {
    if (message.type() === 'error' && /NotFoundError|insertBefore|removeChild/.test(message.text())) errors.push(message.text())
  })
  return errors
}

test('a translated home page keeps working', async ({ page }) => {
  const errors = watchErrors(page)
  await open(page, '/')
  await translate(page)

  // An error message appears, then the list and the count change.
  await page.getByRole('button', { name: 'Add' }).click()
  await expect(page.getByRole('alert')).toBeVisible()
  await page.getByLabel('Item name').fill(`Translated ${Date.now()}`)
  await page.getByRole('button', { name: 'Add' }).click()
  await expect(page.getByRole('alert')).toHaveCount(0)

  await expect(page.getByRole('heading', { name: 'Something went wrong' })).toHaveCount(0)
  expect(errors).toEqual([])
})

test('every page survives translation and moving between pages', async ({ page }) => {
  const errors = watchErrors(page)
  for (const path of PAGES) {
    await open(page, path)
    await translate(page)
    // A client-side move to another page re-renders the frame around translated text.
    const link = page.locator('a[href="/"]').first()
    if (path !== '/' && (await link.isVisible())) {
      await link.click()
      await expect(page).toHaveURL(/\/$/)
    }
    await expect(page.getByRole('heading', { name: 'Something went wrong' })).toHaveCount(0)
  }
  expect(errors).toEqual([])
})
