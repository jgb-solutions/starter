import { expect, test } from 'bun:test'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { compileOptions, compileSettings } from './compile-options'

test('the compiled server reads NODE_ENV when it runs, not when it is built', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'compile-options-'))
  try {
    const entry = join(dir, 'entry.ts')
    const outfile = join(dir, 'server')
    await Bun.write(entry, "console.log(process.env.NODE_ENV === 'production' ? 'production branch' : 'other branch')\n")
    const result = await Bun.build({ ...compileOptions, entrypoints: [entry], compile: { ...compileSettings, outfile } })
    expect(result.success).toBe(true)
    const run = async (NODE_ENV: string) => (await Bun.$`${outfile}`.env({ ...process.env, NODE_ENV }).text()).trim()
    expect(await run('production')).toBe('production branch')
    expect(await run('development')).toBe('other branch')
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
}, 60_000)
