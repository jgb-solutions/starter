/**
 * Gathers what share cards need at run time into one folder (CARDY_DIR, src/server/share-cards.ts): Cardy's
 * fonts and emoji art, and takumi's native renderer for this machine as takumi.node. The compiled server
 * (one executable, no node_modules) can't read them from the packages, so the Dockerfile runs this in its
 * build stage and copies the folder beside the executable, and the E2E server runs it the same way.
 *
 *   bun scripts/cardy-files.ts <folder>
 */
import { cp, mkdir, readdir } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const out = process.argv[2]
if (!out) throw new Error('usage: bun scripts/cardy-files.ts <folder>')

const packageDir = (name: string) => dirname(fileURLToPath(import.meta.resolve(`${name}/package.json`)))
const cardy = packageDir('@jgb-solutions/cardy')
// takumi's renderer for this OS and CPU is its own package beside @takumi-rs/core (an optional dependency,
// so only this machine's is installed).
const takumi = dirname(packageDir('@takumi-rs/core'))
const natives: string[] = []
for (const entry of await readdir(takumi)) {
  if (!entry.startsWith('core-')) continue
  for (const file of await readdir(join(takumi, entry))) if (file.endsWith('.node')) natives.push(join(takumi, entry, file))
}
if (natives.length !== 1) throw new Error(`expected one takumi native renderer, found ${natives.length}: ${natives.join(', ')}`)

await mkdir(out, { recursive: true })
await cp(join(cardy, 'fonts'), join(out, 'fonts'), { recursive: true })
await cp(join(cardy, 'assets'), join(out, 'assets'), { recursive: true })
await cp(natives[0]!, join(out, 'takumi.node'))
console.log(`share card files in ${out} (renderer: ${natives[0]})`)
