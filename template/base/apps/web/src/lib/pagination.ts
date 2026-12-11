/**
 * Index pages paginate with `?page=N` (docs/LESSONS.md, "Lists, images and navigation"): search
 * engines can't scroll, and each page needs its own address. Page 1 is the plain URL (no `?page=1`).
 */

/** A route's `page` search param: a whole number from 2 up, or undefined (page 1, or a bad value). */
export function pageParam(value: unknown): number | undefined {
  const page = typeof value === 'number' ? value : typeof value === 'string' && /^\d+$/.test(value) ? Number(value) : NaN
  return Number.isSafeInteger(page) && page >= 2 ? page : undefined
}

/** How many pages `total` items fill at `perPage` each (at least one, so an empty list has page 1). */
export function pageCount(total: number, perPage: number): number {
  return Math.max(1, Math.ceil(total / perPage))
}

/** The rows a page shows: for the query's LIMIT and OFFSET (keyset pagination for big tables). */
export function pageWindow(page: number | undefined, perPage: number): { limit: number; offset: number } {
  return { limit: perPage, offset: ((page ?? 1) - 1) * perPage }
}
