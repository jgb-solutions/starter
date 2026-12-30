import { useT } from '@/lib/i18n'

/** While a browser-only page loads. The site's header hides meanwhile (styles/globals.css). */
export function PageLoading() {
  const t = useT()
  return (
    <div data-page-loading role="status" aria-label={t('layout.loadingPage')} className="flex justify-center py-24">
      <span className="size-8 animate-spin rounded-full border-4 border-text/20 border-t-brand motion-reduce:animate-none" />
    </div>
  )
}
