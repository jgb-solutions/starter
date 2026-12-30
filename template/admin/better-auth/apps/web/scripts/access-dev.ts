/**
 * Lets your own machine through Cloudflare Access's lock, for the dev server: writes the test keys'
 * public half into the local env file and prints the cookie to set. Run from apps/web:
 *
 *   bun scripts/access-dev.ts     # then restart `bun run dev`
 *
 * Only the dev server and the E2E build trust these keys: a production build refuses to open /admin
 * while any ACCESS_TEST_* setting is set.
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { accessToken, e2eAccessServerEnv } from '../e2e/cf-access'

const file = existsSync('cloudflare.config.ts') ? '.dev.vars' : '.env.local'
const old = existsSync(file) ? readFileSync(file, 'utf8') : ''
const kept = old.split('\n').filter((line) => line && !line.startsWith('ACCESS_TEST_'))
const added = Object.entries(e2eAccessServerEnv()).map(([name, value]) => `${name}='${value}'`)
writeFileSync(file, `${[...kept, ...added].join('\n')}\n`)

console.log(`Wrote the test settings to ${file}. Restart the dev server, then run this in the site's browser console:\n`)
console.log(`document.cookie = 'CF_Authorization=${await accessToken()}; path=/'`)
