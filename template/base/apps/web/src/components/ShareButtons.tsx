import { type CSSProperties, type ReactNode, useState, useSyncExternalStore } from 'react'
import { useT } from '@/lib/i18n'
import { Icon } from './Icon'

/**
 * Share buttons for the most used platforms: WhatsApp, Facebook, X, Telegram, Pinterest (when the
 * page has an image), LinkedIn and email, plus "Copy link" and the phone's own share sheet (which
 * reaches Instagram, Messenger, SMS…). Plain links: no third-party scripts, cookies or trackers, and
 * nothing to add to the Content-Security-Policy. What the shared link looks like comes from the
 * page's seo() tags and share image.
 *
 *   <ShareButtons url={absoluteUrl('/shop/red-dress')} title="Red dress" image={absoluteUrl(shareImagePath('/og/{locale}/red-dress.jpg', locale))} />
 */
type Props = {
  /** The page's absolute URL (its canonical URL). */
  url: string
  /** What the post or message says, e.g. the page title. */
  title: string
  /** Absolute image URL, for Pinterest. */
  image?: string
  /** Heading above the buttons (default: the catalog's "Share", in the page's language); pass '' for none. */
  label?: string
  className?: string
}

const enc = encodeURIComponent

/**
 * Each network's own colour (the usual brand colours): the button is filled with it
 * and the icon is white. Email, copy link and the share sheet stay neutral.
 */
const BRAND_COLORS = {
  WhatsApp: '#25D366',
  Facebook: '#0866FF',
  X: '#000000',
  Telegram: '#26A5E4',
  Pinterest: '#E60023',
  LinkedIn: '#0A66C2',
} as const satisfies Record<string, string>
const noSubscribe = () => () => {}

export function ShareButtons({ url, title, image, label, className = '' }: Props) {
  const t = useT()
  const heading = label ?? t('share.label')
  const [copied, setCopied] = useState(false)
  // The share sheet exists only in the browser (mostly phones): false on the server, so its button
  // appears after hydration.
  const canShare = useSyncExternalStore(
    noSubscribe,
    () => typeof navigator.share === 'function',
    () => false,
  )

  const links: { name: keyof typeof BRAND_COLORS; href: string; icon: ReactNode }[] = [
    { name: 'WhatsApp', href: `https://wa.me/?text=${enc(`${title} ${url}`)}`, icon: <Icon name="whatsapp" /> },
    { name: 'Facebook', href: `https://www.facebook.com/sharer/sharer.php?u=${enc(url)}`, icon: <Icon name="facebook" /> },
    { name: 'X', href: `https://x.com/intent/post?text=${enc(title)}&url=${enc(url)}`, icon: <Icon name="x" /> },
    { name: 'Telegram', href: `https://t.me/share/url?url=${enc(url)}&text=${enc(title)}`, icon: <Icon name="telegram" /> },
    ...(image
      ? [
          {
            name: 'Pinterest' as const,
            href: `https://pinterest.com/pin/create/button/?url=${enc(url)}&media=${enc(image)}&description=${enc(title)}`,
            icon: <Icon name="pinterest" />,
          },
        ]
      : []),
    { name: 'LinkedIn', href: `https://www.linkedin.com/sharing/share-offsite/?url=${enc(url)}`, icon: <Icon name="linkedin" /> },
  ]

  async function copy() {
    try {
      await navigator.clipboard.writeText(url)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      window.prompt(t('share.copyPrompt'), url)
    }
  }

  // A phone shows rows of four (globals.css). With Pinterest the list already has eight, so the share sheet's
  // button stands beside the heading; without it, it's the eighth.
  const more = (
    <button
      type="button"
      className={image ? 'share-btn share-more' : 'share-btn'}
      onClick={() => navigator.share({ title, url }).catch(() => {})}
      aria-label={t('share.more')}
      title={t('share.more')}
    >
      <Icon name="share" />
    </button>
  )

  return (
    <div className={`share ${className}`}>
      {heading && <p className="share-label">{heading}</p>}
      <ul className="share-list">
        {links.map((link) => (
          <li key={link.name}>
            <a
              className="share-btn share-btn-brand"
              style={{ '--share-brand': BRAND_COLORS[link.name] } as CSSProperties}
              href={link.href}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={t('share.on', { network: link.name })}
              title={link.name}
            >
              {link.icon}
            </a>
          </li>
        ))}
        <li>
          <a
            className="share-btn"
            href={`mailto:?subject=${enc(title)}&body=${enc(`${title}\n${url}`)}`}
            aria-label={t('share.email')}
            title={t('share.email')}
          >
            <Icon name="mail" />
          </a>
        </li>
        <li>
          <button type="button" className="share-btn" onClick={copy} aria-label={t('share.copy')} title={t('share.copy')}>
            <Icon name="link" />
          </button>
        </li>
        {canShare && !image && <li>{more}</li>}
      </ul>
      {canShare && image && more}
      <p className="sr-only" role="status" aria-live="polite">
        {copied ? t('share.copied') : ''}
      </p>
      {copied && (
        <p className="share-copied" aria-hidden="true">
          {t('share.copied')}
        </p>
      )}
    </div>
  )
}
