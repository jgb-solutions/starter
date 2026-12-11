import { createRpcClient } from '@__APP_SLUG__/core/rpc/client'
import { createTanstackQueryUtils } from '@orpc/tanstack-query'
import { QueryClient } from '@tanstack/react-query'

/**
 * The website's RPC router, through the typed client from packages/core: every call is checked
 * against the shared contract at compile time. Never call the server any other way.
 *
 * EXPO_PUBLIC_API_URL picks the server: your computer's address while developing (e.g.
 * http://192.168.1.20:3000; the iOS Simulator can use http://localhost:3000), the live site in
 * release builds. Set it in apps/mobile/.env (see .env.example).
 */
export const API_URL = process.env.EXPO_PUBLIC_API_URL ?? 'http://localhost:3000'

export const rpc = createRpcClient({ origin: API_URL })

/** TanStack Query helpers: `useQuery(orpc.<feature>.<procedure>.queryOptions())`, typed from the contract. */
export const orpc = createTanstackQueryUtils(rpc)

export const queryClient = new QueryClient({
  defaultOptions: { queries: { staleTime: 60_000, retry: 2 } },
})
