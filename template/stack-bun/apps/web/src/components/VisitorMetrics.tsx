import { useNonce } from '@/lib/csp-nonce'

const token = import.meta.env.VITE_CF_ANALYTICS_TOKEN as string | undefined

/**
 * Cloudflare Web Analytics (cookieless page views and Core Web Vitals), in production builds only
 * and only when VITE_CF_ANALYTICS_TOKEN is set (Cloudflare dashboard → Web Analytics → add site).
 */
export function VisitorMetrics() {
  const nonce = useNonce()
  if (!import.meta.env.PROD || !token) return null
  return (
    <script
      nonce={nonce}
      defer
      src="https://static.cloudflareinsights.com/beacon.min.js"
      data-cf-beacon={JSON.stringify({ token, spa: true })}
    />
  )
}
