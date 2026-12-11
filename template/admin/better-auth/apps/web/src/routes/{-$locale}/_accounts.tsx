import { createFileRoute } from '@tanstack/react-router'
import { accountsFor } from '@/lib/accounts-i18n'

/**
 * The accounts pages (sign-in, sign-up, account, admin) in every language: /sign-in, /fr/sign-in…
 * This layout adds no markup; it loads the language's accounts catalog once for all of them
 * (lib/accounts-i18n.ts). Every page in it is per person: never cached (server/private-pages.ts).
 */
export const Route = createFileRoute('/{-$locale}/_accounts')({
  beforeLoad: async ({ context }) => ({ accounts: await accountsFor(context.i18n.locale) }),
})
