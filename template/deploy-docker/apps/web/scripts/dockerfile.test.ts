import { describe, expect, it } from 'bun:test'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

/**
 * The image (Dockerfile) runs `bun install` before copying the whole repo, and Bun applies
 * `patchedDependencies` during that install. A patch the Dockerfile hasn't copied by then fails every
 * image build, and CI usually builds the image only on main, so no pull request turns red 
 * 2026-11-23: nothing deployed for a day). When you add a patch, add `COPY patches ./patches` before
 * the install; this test fails until you do.
 */

const root = fileURLToPath(new URL('../../..', import.meta.url))

/** The files and folders the Dockerfile copies before its first `bun install`, as repo paths. */
function copiedBeforeInstall(dockerfile: string): string[] {
  const copied: string[] = []
  for (const raw of dockerfile.split('\n')) {
    const line = raw.trim()
    if (/^RUN\b.*\bbun install\b/.test(line)) return copied
    const copy = /^COPY\s+(?!--from)(.+)$/.exec(line)
    if (!copy) continue
    const parts = copy[1].split(/\s+/).filter((part) => !part.startsWith('--'))
    // Every part but the last is a source.
    for (const source of parts.slice(0, -1)) copied.push(source.replace(/^\.\//, '').replace(/\/$/, ''))
  }
  return copied
}

/** True when `path` is one of the copied files or inside a copied folder. */
function isCopied(path: string, copied: string[]): boolean {
  return copied.some((source) => source === '.' || source === path || path.startsWith(`${source}/`))
}

function read(path: string) {
  return readFileSync(join(root, path), 'utf8')
}

describe('the Dockerfile', () => {
  it('reads what is copied before the install', () => {
    const sample = [
      'FROM oven/bun AS build',
      'COPY package.json bun.lock ./',
      'COPY patches ./patches',
      'RUN bun install',
      'COPY . .',
    ].join('\n')
    const copied = copiedBeforeInstall(sample)
    expect(isCopied('patches/a@1.0.0.patch', copied)).toBe(true)
    expect(isCopied('bun.lock', copied)).toBe(true)
    expect(isCopied('apps/web/package.json', copied)).toBe(false)
    // A file copied only after the install doesn't count.
    expect(isCopied('patches/a@1.0.0.patch', copiedBeforeInstall(sample.replace('COPY patches ./patches\n', '')))).toBe(false)
  })

  it('copies every patched dependency before bun install', () => {
    const pkg = JSON.parse(read('package.json')) as { patchedDependencies?: Record<string, string> }
    const copied = copiedBeforeInstall(read('Dockerfile'))
    const missing = Object.values(pkg.patchedDependencies ?? {}).filter((path) => !isCopied(path, copied))
    expect(missing).toEqual([])
  })

  it('copies the lockfile and the workspace package.json files before bun install', () => {
    const copied = copiedBeforeInstall(read('Dockerfile'))
    for (const path of ['package.json', 'bun.lock', 'apps/web/package.json', 'packages/core/package.json'])
      expect(isCopied(path, copied)).toBe(true)
  })
})
