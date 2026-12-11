// Names and descriptions are free text: escape them for the file they land in. An apostrophe ("Chant d'Espérance")
// would otherwise end a TypeScript string early. bun fmt, run after, picks the quote that needs the fewest escapes.
export function escapeFor(file: string, value: string): string {
  if (/\.(ts|tsx|js|mjs|cjs)$/.test(file)) return value.replaceAll('\\', '\\\\').replaceAll("'", "\\'")
  if (/\.(jsonc?|webmanifest)$/.test(file)) return JSON.stringify(value).slice(1, -1)
  if (/\.svg$/.test(file)) return value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
  return value
}
