import type * as React from 'react'

/**
 * A list item that links to a page, where the whole item is one link, image included 
 * 2026-11-13: "Links should cover thumbnails too"). Put the link in the card's heading
 * (`<h3><Link to=…>Name</Link></h3>`): its ::after stretches over the whole card (`.link-card` in
 * styles/globals.css), so a click anywhere opens it, and screen readers hear one link named by the
 * heading. Buttons or other links inside the card stay clickable on top of it. Never nest links,
 * and never put overflow:hidden on the heading's link itself (WebKit clips the ::after to it); on
 * the card, it's fine.
 */
export function LinkCard({
  as: Tag = 'article',
  image,
  heading,
  className = '',
  children,
}: {
  as?: 'article' | 'li' | 'div'
  /** The thumbnail, first in the card. Decorative (alt="") when the heading already names it. */
  image?: React.ReactNode
  /** An h2–h4 holding the card's one link. */
  heading: React.ReactNode
  className?: string
  /** Anything else: a line of details, a button (it stays clickable). */
  children?: React.ReactNode
}) {
  return (
    <Tag className={`link-card ${className}`}>
      {image}
      {heading}
      {children}
    </Tag>
  )
}
