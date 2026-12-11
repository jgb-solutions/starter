import * as React from 'react'
import { Icon } from './Icon'

/**
 * Any list that moves sideways ("instead of scrollbar there should be top
 * right arrows. Everywhere."). No scrollbar: the row still scrolls by swipe, trackpad and keyboard,
 * and snaps to its items. ‹ › buttons sit at the top right, on the heading's line; each moves the
 * visible width minus one item (so the last item seen stays in view), is disabled at its end, and
 * both hide while the whole row fits. Their space is kept, so nothing shifts when they appear.
 * Based on rows from real apps. Items are the `<li>` children (each sets its own width);
 * `className` sets the track's gap and padding. The list stays a real list for screen readers.
 */
export function ScrollRow({
  as: List = 'ul',
  label,
  heading,
  className = '',
  children,
}: {
  as?: 'ul' | 'ol'
  /** Names the buttons and the list: "Scroll New releases right". */
  label: string
  /** The row's heading (and any "See all" link), left of the arrows. */
  heading?: React.ReactNode
  /** The track's layout: gap and padding (items set their own width). */
  className?: string
  children: React.ReactNode
}) {
  const id = React.useId()
  const track = React.useRef<HTMLUListElement & HTMLOListElement>(null)
  // Until measured (server, first paint) the row is at its start and assumed to overflow.
  const [edges, setEdges] = React.useState({ start: true, end: false, fits: false })

  const measure = React.useCallback(() => {
    const el = track.current
    if (!el) return
    setEdges({
      start: el.scrollLeft <= 4,
      end: el.scrollLeft + el.clientWidth >= el.scrollWidth - 4,
      fits: el.scrollWidth <= el.clientWidth + 4,
    })
  }, [])

  React.useEffect(() => {
    const el = track.current
    if (!el) return
    const observer = new ResizeObserver(measure)
    observer.observe(el)
    return () => observer.disconnect()
  }, [measure])

  function move(direction: 1 | -1) {
    const el = track.current
    if (!el) return
    const item = el.firstElementChild?.getBoundingClientRect().width ?? 0
    const gap = parseFloat(getComputedStyle(el).columnGap) || 0
    const distance = Math.max(el.clientWidth - item - gap, item, 1)
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    el.scrollBy({ left: direction * distance, behavior: reduced ? 'auto' : 'smooth' })
  }

  return (
    <div>
      <div className="mb-3 flex min-h-11 items-center gap-3">
        <div className="min-w-0 flex-1">{heading}</div>
        <div className={`flex shrink-0 gap-2 ${edges.fits ? 'invisible' : ''}`} data-scroll-arrows="">
          <ArrowButton
            side="left"
            disabled={edges.start || edges.fits}
            label={`Scroll ${label} left`}
            controls={id}
            onClick={() => move(-1)}
          />
          <ArrowButton
            side="right"
            disabled={edges.end || edges.fits}
            label={`Scroll ${label} right`}
            controls={id}
            onClick={() => move(1)}
          />
        </div>
      </div>
      <List id={id} ref={track} aria-label={label} onScroll={measure} data-fade={fadeOf(edges)} className={`scroll-row ${className}`}>
        {children}
      </List>
    </div>
  )
}

/** Which side of the row fades: the side(s) with more to see. */
function fadeOf({ start, end, fits }: { start: boolean; end: boolean; fits: boolean }) {
  if (fits || (start && end)) return undefined
  if (start) return 'end'
  if (end) return 'start'
  return 'both'
}

function ArrowButton({
  side,
  disabled,
  label,
  controls,
  onClick,
}: {
  side: 'left' | 'right'
  disabled: boolean
  label: string
  controls: string
  onClick: () => void
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      aria-controls={controls}
      className="inline-flex size-11 items-center justify-center rounded-full border border-white/15 bg-white/5 transition hover:border-brand hover:text-brand disabled:pointer-events-none disabled:opacity-35"
    >
      <Icon name={side === 'left' ? 'chevron-left' : 'chevron-right'} />
    </button>
  )
}
