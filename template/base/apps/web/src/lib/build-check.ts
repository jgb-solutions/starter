import { loadNewBuild, recentlyReloaded } from './new-build'

/** This tab's entry script, as the HTML names it ("/assets/index-….js"), read once when the code loads. */
const ENTRY = typeof document === 'undefined' ? null : entryOf(document)

export function entryOf(page: ParentNode): string | null {
  return page.querySelector('script[type="module"][src^="/assets/"]')?.getAttribute('src') ?? null
}

/**
 * A page that failed (the error page) after a deploy: the tab's code may no longer match the
 * server, with every file still there ("reading 'component'" on a tab opened
 * before the night's deploys; docs/LESSONS.md, "Tabs left open across a deploy"). The home page's
 * HTML names the server's entry script: when it isn't this tab's, open the page the visitor was
 * going to with the new build, once (the same marker as a missing file). Resolves true when it
 * reloads, so the error isn't reported.
 *
 * It asks for "/" (the failing page may fail again, or be slow), with the normal cache: an old
 * cached copy only means no reload, the safe way to fail. Nothing public names the build. The
 * error page loads this file only after an error, so it costs nothing otherwise.
 */
export async function reloadIfNewBuild(entry = ENTRY): Promise<boolean> {
  if (!entry || recentlyReloaded()) return false
  const home = await fetch('/').then(
    (r) => (r.ok ? r.text() : ''),
    () => '', // Offline: a reload wouldn't help.
  )
  // Not a page of ours (an error page in front of the server): no answer.
  if (!/<script[^>]+src="\/assets\//.test(home) || home.includes(`"${entry}"`)) return false
  loadNewBuild()
  return true
}
