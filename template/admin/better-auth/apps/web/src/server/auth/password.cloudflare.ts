import type { PasswordHasher } from '@jgb-solutions/kit/auth'

/**
 * Password hashing on Cloudflare Workers: Better Auth's own scrypt (Workers can't run Bun.password,
 * which TanStack-on-Bun uses for argon2id).
 */
export const passwordHashing: PasswordHasher | undefined = undefined
