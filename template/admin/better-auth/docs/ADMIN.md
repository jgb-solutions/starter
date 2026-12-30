# Accounts and the admin panel

Added by the starter's `scripts/add-admin.ts` (or `--accounts` on `create.ts`). Sign-in is [Better Auth](https://better-auth.com), set up by `@jgb-solutions/kit`'s standard preset (`kit/auth`), the same in every app that uses it: users, sessions and linked accounts live in **this app's own database** (SQLite: D1, or bun:sqlite), with roles and an admin panel at `/admin`. Sign-in: username or email with a password, passkeys, and Google sign-in when its keys are set; still no emails sent (no confirmation, no reset link).

## How it fits together

| Where | What |
| --- | --- |
| `apps/web/src/server/auth/auth.ts` | Better Auth from the kit's `standardAuthOptions`: username or email with a password (hashed by `./password.ts`: argon2id with `Bun.password` on TanStack-on-Bun, Better Auth's scrypt on Workers), passkeys (`src/lib/passkey.ts` runs the browser half), Google when its keys are set, the admin plugin (roles, bans), the bearer plugin (the mobile app's token), rate limits counted in the database. Settings come from the environment through the kit's `authSettings` (unit-tested in the kit). |
| `apps/web/scripts/admin-promote.ts` | `bun run admin:promote <username>`: makes an existing account an admin (the first admin, or any later one). |
| `apps/web/src/server/auth/limits.ts`, `forms.ts`, `visitor.ts`, `client-address.ts` | The try counter, the website's sign-in, sign-up and password change through it, and whose address a request comes from (below). |
| `apps/web/src/db/auth-schema.ts` | Better Auth's tables and the try counter's, exported from `src/db/schema.ts`; the migration comes from `bun run db:generate`. |
| `apps/web/src/routes/api/auth/$.ts` | Better Auth's endpoints: passkeys (`/api/auth/passkey/*`), the mobile app's calls. |
| `apps/web/src/server/account.ts` | `currentViewer()` and the server functions the sign-in, sign-up and account pages call: sign-in by username or email, sign-up, the password, passkeys, "Continue with Google" and "Connect Google". Pages ship no auth library to the browser. |
| `apps/web/src/server/admin.ts` | The panel's server functions; each checks the caller's role. "Set a new password" gives someone who forgot theirs a random one, shown once to the admin, and signs them out everywhere. |
| `apps/web/src/server/rpc/auth.ts` | The RPC router's sign-in, from the kit's `authMiddleware`: `withUser` puts the caller in `context.user` (the site's cookie or the app's `Authorization: Bearer` token), `requireUser` and `requireAdmin` guard procedures. `account.me` is the app's "who am I". |
| `packages/core/src/roles.ts`, `auth.ts`, `auth-text.ts` | Roles (the kit's `defineRoles`, browser-safe), input rules (Zod, server side), the wording of error codes. |
| `packages/core/src/messages/accounts/` | All the accounts pages' words, one file per language (English first); `accounts-i18n.ts` loads them. The pages are in `routes/{-$locale}/_accounts/`, in every language (`docs/I18N.md`). |

## Settings (the environment, on every stack)

Set them where the stack keeps settings: a Worker's Variables and Secrets (Cloudflare dashboard) or your deploy platform's environment settings (Docker). Locally, `add-admin` wrote a `BETTER_AUTH_SECRET` to `.dev.vars` (Cloudflare) or `.env.local` (Bun); both are git-ignored.

| Setting | What |
| --- | --- |
| `BETTER_AUTH_SECRET` | Required. A long random string (`openssl rand -base64 32`). Changing it signs everyone out. |
| `SIGN_UP=off` | Closes public sign-up (Google's too). Existing accounts still sign in. |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | Optional: "Continue with Google" and "Connect Google" appear when both are set (see Google sign-in below). |
| `ADMIN_EMAILS` | Optional, for Google: an account created **with Google** whose address is listed (comma-separated) starts as admin. An email-and-password sign-up with that address does not: the address is never confirmed, so anyone could claim it. |

## Before the first deploy

1. Generate and apply the migration: `bun run db:generate` already ran when the add-on was added; it deploys with the next release like any migration (D1: `db:migrate`; bun:sqlite: at start).
2. Set `BETTER_AUTH_SECRET` in production (and Google's keys, if you want Google).
3. Give the first admins the role (below).

## Admins

An admin is an account with the `admin` role. Signing up doesn't give it (the one exception: a Google sign-up whose confirmed address is in `ADMIN_EMAILS`).

**The first admins:** each signs up on the site, then you run this once per account from your own terminal (never paste a password anywhere), in `apps/web`:

- TanStack-on-Bun, inside the container: `bun scripts/admin-promote.ts <username> --sqlite /data/app.sqlite`.
- TanStack-on-Cloudflare, with cf signed in (`bunx cf auth login`): `bun run admin:promote <username> --remote`.

They sign in again (or wait 5 minutes) and `/admin` opens.

**Promoting others:** an admin opens `/admin/users`, finds the account and picks **Admin** under "Role". Picking another role takes it away, and that counts at the very next admin call. Nobody can change their own role.

## Security choices

Before changing sign-in, add Better Auth's official skills: `bunx skills add better-auth/skills -s better-auth-best-practices -s better-auth-security-best-practices -a claude-code`. Run the commands they show with `bunx --bun`, not npx; their email flows don't apply here (no emails are sent). The security one is the checklist for the security review of any sign-in change.

- No emails: addresses aren't confirmed, and there's no reset link. A forgotten password is replaced by a passkey, or by an admin ("Set a new password" on `/admin/users`). An address is optional at sign-up; without one the account gets a placeholder that is never shown or mailed.
- Nobody becomes admin by signing up: the first admin is promoted from the server (`admin:promote`), and `ADMIN_EMAILS` only counts for addresses Google confirmed.
- Google joins an existing account only when that account's address is confirmed (made with Google): "merge only confirmed". Otherwise someone could sign up first with another person's address and a password they know.
- A session never keeps the visitor's IP address or browser (the kit's preset, and the privacy page says so).
- Tries are limited per visitor address and per account name, on the website's forms and on `/api/auth` alike (below).
- Better Auth only answers for the site's own hosts, whatever Host header a request sends.
- Only the addresses that the pages and the phone app call are answered under `/api/auth`; the rest of the library is a 404 there (`/api/auth/get-session` too: a health check asks for `/api/health`). `openPaths` in `standardAuthOptions` opens another one.
- Every admin call checks the role on the server (below). Banned accounts are signed out and treated as signed out.
- Pages for one person (`/admin`, `/account`, `/sign-in`, `/sign-up`) and every page served to a signed-in visitor answer `private, no-store` (`src/server/private-pages.ts`), and so do per-person RPC answers.

## Sign-in limits

The website's sign-in, sign-up and password change, and everything under `/api/auth`, count each try **before** the password is checked, in the app's own database, so every instance counts together.

- **What is counted:** tries per visitor address, and password tries per account name (a username or an address, wherever they come from). Only a keyed hash is stored, made with `BETTER_AUTH_SECRET`; finished counts are deleted as new ones start.
- **Right passwords cost nothing:** a sign-in or password change that works gives its tries back. New accounts stay counted.
- **A stranger can't shut an owner out for long:** one address runs into its own limit first, and can only spend part of an account's tries. Someone using several addresses can spend them all, a short window at a time, and keep doing so: password sign-in to that account is unreliable while they do (a passkey or Google still works). That is the price of slowing down guessing. A username and its email address are counted apart.
- **When the database can't be written,** the try is refused (the page says something went wrong) and no password is checked. A sign-in writes its session there, so it couldn't have worked anyway.
- **Whose address:** on Cloudflare Workers, `CF-Connecting-IP`, which Cloudflare sets. On your own server, the proxy's `X-Forwarded-For` (its last address), and `CF-Connecting-IP` only when that address is one of Cloudflare's; a connection straight from the internet is its own address. Headers a visitor can set are never believed. If another proxy sits between Cloudflare and the server (a tunnel in front of Traefik), tell that proxy to pass the forwarded address on, or every visitor counts as one. Keep the server reachable only through Cloudflare if you use it, and prefer a tunnel or [Authenticated Origin Pulls](https://developers.cloudflare.com/ssl/origin-configuration/authenticated-origin-pull/): a Cloudflare Worker that calls your server directly comes from a Cloudflare address too, and can [name any visitor](https://developers.cloudflare.com/fundamentals/reference/http-headers/). The per-account limit holds either way.
- The limits themselves are in `src/server/auth/limits.ts` and the kit's `RATE_LIMIT_RULES`. A new form that tests a password goes through `forms.ts`.

## The admin panel's lock: the role

`/admin` and every admin call open on the account's **admin role** alone, read fresh from the database on the server at each call: a role taken away or a ban counts at once. The pages are a shell anyone could load; they show nothing without the server's answer. Better Auth's own `/api/auth/admin/*` addresses answer 404 (never open one with `openPaths`: they read the role from the session cookie's cache). The panel needs no Cloudflare Access.

Admin passwords are the only thing between a stranger and the panel: use a passkey or Google for admin accounts.

### When a session ends on an open page

A page that can't load goes to sign-in (or reloads once by itself, then says so with a button). A refused change reloads nothing: the page keeps what was typed, and the button signs in again in a new tab.

## A button that needs an account

Send signed-out visitors to sign in with a reason, and finish what they tapped once they're back:

1. Add the reason to `SIGN_IN_REASONS` (`packages/core/src/sign-in-reason.ts`), its notice to `signInReasonText` and the toast to `DONE_ACTIONS` (`packages/core/src/sign-in-text.ts`), with their words under `reasons` and `done` in every accounts catalog.
2. The button, signed out, keeps what to do in this tab's memory and opens sign-in with the reason: `setPending({ kind: 'favorite', name: item.name, run: () => addFavorite({ data: { id: item.id } }) })`, then `navigate({ to: '/{-$locale}/sign-in', params: localeParams(locale), search: { redirect: location.pathname + location.search, reason: 'favorite' } })`. `<SignInNotice>` shows the reason (with the item's name) on sign-in and sign-up, which pass it to each other.
3. Once the visitor is in, sign-in runs it (`finishPending`) and goes back with `#done=favorite`; `<DoneToastGate>` in the root route shows the toast and takes the fragment off at once. With nothing pending, a visitor who came from `/account` or `/admin` gets "You're signed in."

## Adding a role

1. Add it to `ROLES` (and its name under `roles` in every accounts catalog) in `packages/core/src/roles.ts`, and give it permissions in `apps/web/src/server/auth/access.ts`; add it to `ADMIN_PANEL_ROLES` if it may open the panel.
2. Check it on the server (`currentViewer()`, `requireAdmin`), never only in the page.

## Adding an admin page

Create `apps/web/src/routes/{-$locale}/_accounts/admin/<name>.tsx` (inside the guarded `/admin` frame, so it is browser-only; its words go in every accounts catalog), add it to `ADMIN_NAV` in `routes/{-$locale}/_accounts/admin.tsx` (a catalog key), and put its data in server functions that take `.middleware([adminCall])` and call `requireAdmin()` (see `server/admin.ts`). Import them inside the `loader`, never at the top of the route file; put admin-only components in `src/components/admin/`; give the route `errorComponent: AdminError`. Add it to `SIGNED_IN` in `e2e/account-pages.spec.ts` for the accessibility and phone checks.

## The mobile app

With the Expo app (`apps/mobile`), sign-in is already set up: `apps/mobile/src/lib/auth.ts` and the sign-in, sign-up and account screens; its README's "Accounts" section says how, and Continue with Google on Android (`modules/google-credential`), and what is left for later (passkeys in the app need its signing). Underneath: the app signs in through Better Auth's API (`POST /api/auth/sign-in/username` or `/sign-in/email`); its bearer plugin returns the session token in the `set-auth-token` header. `@jgb-solutions/kit/auth/expo`'s `createMobileAuth` does all of it (secure storage, Bearer, Google with an ID token, passkeys). Send it as `Authorization: Bearer <token>` through `createRpcClient({ headers })`: `account.me` returns the signed-in person, and procedures for a signed-in person use `requireUser` (POST only, `private, no-store`).

## Passkeys

Signed-in people add a passkey on `/account` ("Add a passkey"), then use "Sign in with a passkey" on `/sign-in`. A passkey belongs to the host it was made on: one made on the live site doesn't work on a preview or on `localhost`, and the reverse. There's nothing to set: the passkey plugin takes the relying party from the request's host, one of the preset's trusted hosts (`passkeyOrigin: 'request'` in `src/server/auth/auth.ts`). The `passkey` table is in `src/db/auth-schema.ts`. The E2E test signs in with a virtual authenticator on `localhost`, because browsers refuse passkeys on an IP address.

Removing a passkey asks for a sign-in from the last five minutes, and not one with a passkey added in the last seven days; otherwise `/account` says what to do.

## Google sign-in

Built in and off until its keys are set. To turn it on:

1. Google Cloud Console → APIs & Services → Credentials → Create an OAuth client ID (Web application). Authorized redirect URI: `https://<site>/api/auth/callback/google` (and `http://localhost:<port>/api/auth/callback/google` for local testing).
2. Set `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` in production (`GOOGLE_MOBILE_CLIENT_IDS` adds the mobile apps' clients, for their ID-token sign-in).
3. "Continue with Google" appears on sign-in and sign-up, and "Connect Google" on `/account`.

How accounts join, "merge only confirmed":

- A new Google address makes a new account (its username comes from the name).
- A Google address that matches an account made with Google joins it.
- A Google address that matches an email-and-password account is refused: the page says "An account with this address already exists. Sign in with your password, then connect Google from your account page." On `/account`, "Connect Google" links any Google account the person signs into (its address may differ); every session stays, and from then on "Continue with Google" signs into that account. A Google sign-in that joins a confirmed account ends every session of that account (kit 0.2.2).

The wording is in the accounts catalogs under `errors` (`ACCOUNT_NOT_LINKED`, `GOOGLE_ALREADY_LINKED`, `GOOGLE_EMAIL_NOT_CONFIRMED`). GitHub and other providers stay out unless a project asks for them.
