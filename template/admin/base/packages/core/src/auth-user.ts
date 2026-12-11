import * as z from 'zod'
import { ROLES } from './roles'

/**
 * The signed-in person, as every door sees them: `context.user` in the RPC router, `currentViewer()`
 * in server functions, and `account.me` for the mobile app. Better Auth's session fills this shape,
 * so services and procedures never depend on the sign-in library. `email` is null for an account made
 * without one (its internal placeholder is never shown).
 */
export const AuthUserSchema = z.object({
  id: z.string(),
  username: z.string(),
  name: z.string(),
  email: z.string().nullable(),
  image: z.string().nullable(),
  role: z.enum(ROLES),
})
