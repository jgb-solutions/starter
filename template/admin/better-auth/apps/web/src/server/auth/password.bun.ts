import { argon2idHasher } from '@jgb-solutions/kit/auth/bun'

/**
 * Password hashing on TanStack-on-Bun: argon2id through Bun.password,
 * at OWASP's minimum cost (19 MiB, 2 passes) so many sign-ins at once stay light on the server. On
 * Cloudflare Workers, which can't run Bun, the add-on writes a password.ts that keeps Better Auth's
 * own scrypt.
 */
export const passwordHashing = argon2idHasher({ memoryCost: 19456, timeCost: 2 })
