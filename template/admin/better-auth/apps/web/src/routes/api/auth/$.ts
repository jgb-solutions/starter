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
const PASSWORD_PATHS = new Set(['/api/auth/sign-in/email', '/api/auth/sign-in/username', '/api/auth/change-password'])

const handle = async ({ request }: { request: Request }) => {
  const auth = await getAuth()
  const { headers, marked } = asVisitor(request.headers, getRequestIP())
  const visit = new Request(asPublicRequest(request, SITE.url), { headers })
  const checked = PASSWORD_PATHS.has(new URL(request.url).pathname)
  return attempts.during(
    marked,
    (response: Response) => checked && response.ok,
    () => auth.handler(visit),
  )
}

export const Route = createFileRoute('/api/auth/$')({
  server: { handlers: { GET: handle, POST: handle } },
})
