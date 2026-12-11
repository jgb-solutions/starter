import { createFileRoute } from '@tanstack/react-router'
import { SITE } from '@__APP_SLUG__/core/site'
import { i18nOf, useT } from '@/lib/i18n'
import { seo } from '@/lib/seo'

export const Route = createFileRoute('/{-$locale}/privacy')({
  head: ({ match }) => {
    const { t, locale } = i18nOf(match.context.i18n)
    return seo({ title: t('privacy.title'), description: t('privacy.description', { site: SITE.name }), path: '/privacy', locale })
  },
  component: Privacy,
})

/** Starting point only: update it (in every language) whenever the site collects, stores or shares anything new. */
function Privacy() {
  const t = useT()
  return (
    <>
      <article className="max-w-2xl space-y-4">
        <h1 className="text-3xl font-black">{t('privacy.title')}</h1>
        <p className="text-muted">{t('privacy.lastUpdated', { date: '__TODAY__' })}</p>
        <p>{t('privacy.intro', { site: SITE.name })}</p>
        <h2 className="text-xl font-bold pt-4">{t('privacy.analyticsHeading')}</h2>
        <p>{t('privacy.analytics')}</p>
        <h2 className="text-xl font-bold pt-4">{t('privacy.errorsHeading')}</h2>
        <p>{t('privacy.errors')}</p>
        <h2 className="text-xl font-bold pt-4">{t('privacy.languageHeading')}</h2>
        <p>{t('privacy.language')}</p>
      </article>
    </>
  )
}
