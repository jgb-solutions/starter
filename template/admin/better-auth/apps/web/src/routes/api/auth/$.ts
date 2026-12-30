import { createFileRoute } from '@tanstack/react-router'
import { asPublicRequest } from '@jgb-solutions/kit/auth'
import { SITE } from '@__APP_SLUG__/core/site'
import { getRequestIP } from '@tanstack/react-start/server'
import { attempts, getAuth } from '@/server/auth/auth'
import { asVisitor } from '@/server/auth/visitor'

/**
 * Better Auth's endpoints: passkeys, Google's callback, and the mobile app's calls. A proxy or tunnel
 * that ends HTTPS before the server makes requests for the site arrive as `http://`; they get the
 * site's protocol back, or Google refuses the token exchange ("redirect_uri_mismatch").
 */
/** The addresses that check a password: a right one gives its tries back. */
const PASSWORD_PATHS = new Set(['/api/auth/sign-in/email', '/api/auth/sign-in/username'])

const handle = async ({ request }: { request: Request }) => {
  // Better Auth counts a request before it looks at its origin: another website must not be able to use
  // up its visitor's tries. Nothing of ours, nor Google's way back (a GET), posts from another site.
  if (request.method === 'POST' && request.headers.get('sec-fetch-site') === 'cross-site') return new Response(null, { status: 403 })
  const auth = await getAuth()
  const visitor = asVisitor(request.headers, getRequestIP())
  const visit = new Request(asPublicRequest(request, SITE.url), { headers: visitor.headers })
  const checked = PASSWORD_PATHS.has(new URL(request.url).pathname)
  return attempts.during(
    visitor,
    (response: Response) => checked && response.ok,
    () => auth.handler(visit),
  )
}

export const Route = createFileRoute('/api/auth/$')({
  server: { handlers: { GET: handle, POST: handle } },
})
