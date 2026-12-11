import { createFileRoute } from '@tanstack/react-router'
import { asPublicRequest } from '@jgb-solutions/kit/auth'
import { SITE } from '@__APP_SLUG__/core/site'
import { getAuth } from '@/server/auth/auth'

/**
 * Better Auth's endpoints: passkeys, Google's callback, and the mobile app's calls. A proxy or tunnel
 * that ends HTTPS before the server makes requests for the site arrive as `http://`; they get the
 * site's protocol back, or Google refuses the token exchange ("redirect_uri_mismatch").
 */
const handle = async ({ request }: { request: Request }) => (await getAuth()).handler(asPublicRequest(request, SITE.url))

export const Route = createFileRoute('/api/auth/$')({
  server: { handlers: { GET: handle, POST: handle } },
})
