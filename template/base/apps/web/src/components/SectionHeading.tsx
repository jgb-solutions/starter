import { Icon, type IconName } from './Icon'

/** The theme's accents (--color-accent-1…3 in styles/globals.css). */
export type Accent = 1 | 2 | 3

export const accentColor = (accent: Accent) => `var(--color-accent-${accent})`

/**
 * A section's heading with its icon on a tile tinted with the section's accent, so sections are
 * told apart at a glance (icons and colour accents wherever they make sense). The
 * heading keeps its own text; the icon is decorative.
 *
 *   <SectionHeading icon="list" accent={2}>Example items</SectionHeading>
 */
export function SectionHeading({
  icon,
  accent = 1,
  as: Tag = 'h2',
  className = '',
  children,
}: {
  icon: IconName
  accent?: Accent
  as?: 'h2' | 'h3'
  className?: string
  children: React.ReactNode
}) {
  const color = accentColor(accent)
  return (
    <Tag className={`flex items-center gap-3 text-xl font-bold ${className}`}>
      <span
        aria-hidden="true"
        className="inline-flex size-9 shrink-0 items-center justify-center rounded-xl"
        style={{ color, backgroundColor: `color-mix(in oklab, ${color} 15%, transparent)` }}
      >
        <Icon name={icon} size={20} />
      </span>
      <span className="min-w-0">{children}</span>
    </Tag>
  )
}
