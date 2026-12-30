import { createFileRoute, useRouter } from '@tanstack/react-router'
import { useState } from 'react'
import { localizedPath } from '@__APP_SLUG__/core/locales'
import { absoluteUrl, SITE } from '@__APP_SLUG__/core/site'
import { Icon } from '@/components/Icon'
import { SectionHeading } from '@/components/SectionHeading'
import { ShareButtons } from '@/components/ShareButtons'
import { i18nOf, useI18n } from '@/lib/i18n'
import { wordsOf } from '@/lib/plain-error'
import { seo, website } from '@/lib/seo'
import { addItem, listItems } from '@/server/items'

export const Route = createFileRoute('/{-$locale}/')({
  loader: () => listItems(),
  head: ({ match }) => {
    const { t, locale } = i18nOf(match.context.i18n)
    return seo({ title: SITE.name, description: t('site.description'), path: '/', locale, jsonLd: [website(locale)] })
  },
  component: Home,
})

function Home() {
  const { total, latest } = Route.useLoaderData()
  const { t, locale } = useI18n()
  const router = useRouter()
  const [name, setName] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault()
    setSaving(true)
    setError(null)
    try {
      await addItem({ data: { name } })
      setName('')
      await router.invalidate()
    } catch (err) {
      setError(wordsOf(err, t('home.saveFailed')))
    } finally {
      setSaving(false)
    }
  }

  return (
    <>
      <h1 className="text-4xl font-black mb-3">{SITE.name}</h1>
      <p className="text-muted text-lg mb-10">{t('site.description')}</p>

      <section className="rounded-2xl bg-surface p-6 max-w-xl">
        <SectionHeading icon="list" accent={2} className="mb-2">
          {t('home.itemsHeading')}
        </SectionHeading>
        <p className="text-muted mb-4" data-testid="item-total">
          {t('home.itemTotal', { count: total })}
        </p>
        <form onSubmit={onSubmit} className="flex gap-3 mb-4">
          <label htmlFor="item-name" className="sr-only">
            {t('home.itemName')}
          </label>
          <input
            id="item-name"
            className="input"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder={t('home.addPlaceholder')}
          />
          <button type="submit" className="btn" disabled={saving}>
            {t('home.add')}
          </button>
        </form>
        {error && (
          <p role="alert" className="text-danger mb-4">
            {error}
          </p>
        )}
        {/* Items are content: shown as written, in whatever language (docs/I18N.md). */}
        {latest.length ? (
          <ul className="space-y-1">
            {latest.map((item) => (
              <li key={item.id}>{item.name}</li>
            ))}
          </ul>
        ) : (
          // An empty list says so, and what to do next, instead of showing nothing.
          <div className="flex items-center gap-3 rounded-xl border border-dashed border-line p-4 text-muted">
            <Icon name="inbox" size={24} className="shrink-0" />
            <div>
              <p className="font-semibold text-text">{t('home.emptyTitle')}</p>
              <p className="text-sm">{t('home.emptyHint')}</p>
            </div>
          </div>
        )}
      </section>

      <ShareButtons className="mt-10" url={absoluteUrl(localizedPath('/', locale))} title={SITE.name} />
    </>
  )
}
