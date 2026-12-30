import { passesAccess } from './cf-access'
import { isAdminPath } from './admin-path'

/**
 * A page load of /admin without a good Access token is a 404, before the app sees it (src/server.ts):
 * the answer carries none of the panel, and doesn't say there is one. Null for every other request.
 */
export async function adminNotFound(request: Request): Promise<Response | null> {
  if (!isAdminPath(new URL(request.url).pathname) || (await passesAccess(request.headers))) return null
  return new Response('<!doctype html><meta charset="utf-8"><meta name="robots" content="noindex"><title>404</title><h1>404</h1>', {
    status: 404,
    headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'private, no-store' },
  })
}
