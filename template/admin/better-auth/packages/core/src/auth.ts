import { isLocale } from './locales'
import * as z from 'zod'
import { isSafeRedirectPath } from './auth-text'
import { PASSWORD_MAX, PASSWORD_MIN, ROLES, USERNAME_MAX, USERNAME_MIN, USERNAME_PATTERN } from './roles'

/**
 * Account forms and admin actions: input rules shared by the server functions and (later) the
 * mobile app. Server-side only in the website (pages import roles.ts, which is Zod-free).
 */

const email = z.email('Enter a valid email address.').trim().toLowerCase().max(254)
const password = z
  .string()
  .min(PASSWORD_MIN, `Use at least ${PASSWORD_MIN} characters.`)
  .max(PASSWORD_MAX, `Use at most ${PASSWORD_MAX} characters.`)

/** Only paths on this site, never another origin (the same check as the pages: auth-text.ts, isSafeRedirectPath). */
export const RedirectSchema = z.string().max(500).refine(isSafeRedirectPath, 'Invalid redirect.').optional()

const username = z
  .string()
  .trim()
  .toLowerCase()
  .min(USERNAME_MIN, `Use at least ${USERNAME_MIN} characters.`)
  .max(USERNAME_MAX, `Use at most ${USERNAME_MAX} characters.`)
  .regex(USERNAME_PATTERN, 'Use only letters, digits, dots and underscores.')

/** A username or an email address: sign-in takes either. */
const login = z.string().trim().toLowerCase().min(1, 'Enter your username or email.').max(254)

export const SignInSchema = z.object({ login, password: z.string().min(1).max(PASSWORD_MAX), redirect: RedirectSchema })
/** Sign-up: a username and a password; an email address is optional (never mailed: no emails are sent). */
export const SignUpSchema = z.object({ username, email: email.optional(), password })
/** The page's language (kit: en, fr, es, ht), so Google's round trip comes back to the same language. */
const LocaleSchema = z.string().max(5).refine(isLocale, 'Unknown language.').optional()
/** "Continue with Google": where to go once signed in, and in which language. */
export const GoogleStartSchema = z.object({ redirect: RedirectSchema, locale: LocaleSchema })
/** "Connect Google" on the account page: the page's language. */
export const GoogleConnectSchema = z.object({ locale: LocaleSchema })
/** A passkey of the signed-in person, by its id (account page: remove). */
export const PasskeyIdSchema = z.object({ id: z.string().min(1).max(200) })
/** Changing one's own password on the account page. */
export const ChangePasswordSchema = z.object({ currentPassword: z.string().min(1).max(PASSWORD_MAX), password })

export const ListUsersSchema = z.object({
  search: z.string().trim().max(254).optional(),
  page: z.number().int().min(1).max(10_000).default(1),
})
export const SetRoleSchema = z.object({ userId: z.string().min(1).max(100), role: z.enum(ROLES) })
export const UserIdSchema = z.object({ userId: z.string().min(1).max(100) })
export const BanUserSchema = UserIdSchema.extend({ reason: z.string().trim().max(200).optional() })
