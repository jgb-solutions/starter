/**
 * A tab opened before a deploy may ask for a build file that's gone (docs/LESSONS.md, "Tabs left
 * open across a deploy"): Vite then fires vite:preloadError. The page loads the new build by
 * opening the page the visitor was going to (or reloading, if none), once: a marker in
 * sessionStorage stops a loop when the file is missing for another reason.
 *
 * Optional code (error reporting) loads through `loadOptional`: an ad blocker blocking it isn't a
 * new build, so it's skipped with no reload and no error (a blocked chunk
 * reloaded the page on the visitor's first error). Vite signals every failure the same way
 * and Safari's message names no file, so the reload waits one task: the optional loader, whose
 * import resolved empty in the meantime, claims its failure first. The marker is written only when
 * the page really reloads.
 */
const MARKER = 'app:loaded-new-build'
const GUARD_MS = 60_000

/** The page being opened (set by the router before each navigation, cleared once it shows). */
let opening: string | null = null

/** Failures claimed by `loadOptional` and not yet matched with their event. */
let claimed = 0

export function setOpening(href: string | null): void {
  opening = href
}

export function recentlyReloaded(): boolean {
  try {
    return Date.now() - Number(sessionStorage.getItem(MARKER) ?? 0) < GUARD_MS
  } catch {
    return true // Storage blocked: no marker to stop a loop, so never reload.
  }
}

export function loadNewBuild(): void {
  try {
    sessionStorage.setItem(MARKER, String(Date.now()))
  } catch {
    return // Storage blocked: no marker to stop a loop, so no reload.
  }
  if (opening) window.location.assign(opening)
  else window.location.reload()
}

export function reloadOnMissingBuildFile(): void {
  window.addEventListener('vite:preloadError', (event) => {
    if (recentlyReloaded()) return
    event.preventDefault()
    setTimeout(() => {
      if (claimed > 0) claimed--
      else loadNewBuild()
    }, 0)
  })
}

/**
 * Loads code the page works without. Blocked (an ad blocker), offline or missing: null, with no
 * reload and no error.
 */
export async function loadOptional<T extends object>(load: () => Promise<T | undefined>): Promise<T | null> {
  let module: T | undefined
  try {
    module = await load()
  } catch {
    // Not cancelled (a reload in the last minute, or no handler): nothing to claim.
    return null
  }
  if (module) return module
  // The handler cancelled the failure, so the import resolved empty: no reload for it.
  claimed++
  return null
}
