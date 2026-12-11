import { Link } from '@tanstack/react-router'
import { useT } from '@/lib/i18n'
import { Icon } from './Icon'

/**
 * Previous and Next for an index page that paginates with `?page=N` (src/lib/pagination.ts): plain
 * links, so search engines follow them, with `rel="prev"` and `rel="next"`. The route validates its
 * search with `pageParam` and its head gives each page its own canonical URL:
 *
 *   validateSearch: (search) => ({ page: pageParam(search.page) }),
 *   head: ({ match }) => seo({ …, path: match.search.page ? `/shows?page=${match.search.page}` : '/shows' }),
 *   …
 *   <Pagination page={page ?? 1} pages={pageCount(total, PER_PAGE)} />
 */
export function Pagination({ page, pages, label }: { page: number; pages: number; label?: string }) {
  const t = useT()
  if (pages <= 1) return null
  const link =
    'inline-flex min-h-11 items-center gap-2 rounded-xl border border-white/15 px-4 font-semibold hover:border-brand hover:text-brand'
  return (
    <nav aria-label={label ?? t('pagination.label')} className="mt-10 flex items-center justify-between gap-3">
      {page > 1 ? (
        <Link
          to="."
          search={(prev: Record<string, unknown>) => ({ ...prev, page: page - 1 > 1 ? page - 1 : undefined })}
          rel="prev"
          className={link}
        >
          <Icon name="chevron-left" size={18} />
          {t('pagination.previous')}
        </Link>
      ) : (
        <span />
      )}
      <p className="text-sm text-muted" aria-current="page">
        {t('pagination.pageOf', { page, pages })}
      </p>
      {page < pages ? (
        <Link to="." search={(prev: Record<string, unknown>) => ({ ...prev, page: page + 1 })} rel="next" className={link}>
          {t('pagination.next')}
          <Icon name="chevron-right" size={18} />
        </Link>
      ) : (
        <span />
      )}
    </nav>
  )
}
