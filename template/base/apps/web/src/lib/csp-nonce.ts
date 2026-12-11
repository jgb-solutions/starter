import { useRouter } from '@tanstack/react-router'
import { getGlobalStartContext } from '@tanstack/react-start'

/**
 * This response's CSP nonce, on the server: the server entry passes it as the request context
 * (`handler.fetch(request, { context: { nonce } })`, security-headers.ts). Undefined in the browser,
 * where scripts added later are trusted through 'strict-dynamic' instead.
 */
export function requestNonce(): string | undefined {
  if (typeof window !== 'undefined') return undefined
  try {
    const context: unknown = getGlobalStartContext()
    if (context && typeof context === 'object' && 'nonce' in context && typeof context.nonce === 'string') return context.nonce
  } catch {
    // Outside a request (the Bun server builds a route table at start-up): nothing renders there.
  }
  return undefined
}

/** The nonce for a `<script>` a component renders itself (`<script nonce={useNonce()} …>`). */
export function useNonce(): string | undefined {
  return useRouter().options.ssr?.nonce
}
