import { defineRoles, PASSWORD, USERNAME } from '@jgb-solutions/kit/auth/rules'

/**
 * Account roles. Browser-safe (no Zod). `user` is every new account; `admin` can open /admin and
 * manage users. Add a project's own roles here (e.g. 'editor'), give them permissions in
 * apps/web/src/server/auth/access.ts, and a label below. The rules come from @jgb-solutions/kit, the
 * same in every app: `roleOf` reads Better Auth's role list ("user,admin"), an admin-panel role first.
 */
export const { ROLES, DEFAULT_ROLE, ADMIN_PANEL_ROLES, isRole, roleOf, canOpenAdmin } = defineRoles({
  roles: ['user', 'admin'],
  defaultRole: 'user',
  adminPanel: ['admin'],
})
export type Role = (typeof ROLES)[number]

/** Passwords: 12 to 128 characters (the kit's rule). */
export const PASSWORD_MIN = PASSWORD.min
export const PASSWORD_MAX = PASSWORD.max

/** Usernames: 3 to 30 lower-case letters, digits, dots and underscores (the kit's rule, also Better Auth's username plugin). */
export const USERNAME_MIN = USERNAME.min
export const USERNAME_MAX = USERNAME.max
export const USERNAME_PATTERN = USERNAME.pattern
