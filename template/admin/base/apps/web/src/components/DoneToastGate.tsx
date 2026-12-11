import { type ComponentType, useEffect, useState } from 'react'

type Loaded = { Toast: ComponentType<{ value: string }>; value: string }

/**
 * Mounted once in the root route, but only a hash check: the toast (DoneToast) loads when the page was
 * reached with `#done=…`, which sign-in adds after finishing what the visitor tried. A fragment never
 * reaches the server or the cache. It's removed at once, so Back or a reload doesn't repeat it.
 */
export function DoneToastGate() {
  const [loaded, setLoaded] = useState<Loaded>()
  useEffect(() => {
    const value = /^#done=([\w-]{1,20})$/.exec(window.location.hash)?.[1]
    if (!value) return
    history.replaceState(history.state, '', window.location.pathname + window.location.search)
    void import('./DoneToast').then(({ DoneToast }) => setLoaded({ Toast: DoneToast, value }))
  }, [])
  return loaded ? <loaded.Toast value={loaded.value} /> : null
}
