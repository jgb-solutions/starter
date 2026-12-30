/**
 * Which of the browser's files a visitor may get hold something of /admin's (check-bundle-size.ts).
 * Read by source module, so it holds whatever the files are named or however they're grouped.
 */

/** Only /admin's. Its route files' own lines (address, title, loader) ship with every page's, as they must. */
export const ADMIN_MODULE = /\/src\/components\/admin\/|\/src\/server\/admin\.ts|\/src\/lib\/admin-|\/_accounts\/admin(\/[^?]*)?\.tsx\?/
/** /admin's route files as written: what they load later is /admin's. */
const ADMIN_ROUTE = /\/_accounts\/admin(\/[^?]*)?\.tsx$/

/** Each browser file → each of its modules → the modules that one loads later. */
export type BrowserFiles = Record<string, Record<string, string[]>>

/**
 * `start`: the files visitors' pages load at once. `closure`: a file and all it imports. Follows what
 * they load later too. Returns one line per problem.
 */
export function adminLeaks(files: BrowserFiles, start: Iterable<string>, closure: (names: Iterable<string>) => Set<string>): string[] {
  const fileOf = new Map(Object.entries(files).flatMap(([file, modules]) => Object.keys(modules).map((id) => [id, file] as const)))
  const visitors = closure(start)
  // A start file the build's list doesn't name would be read as holding nothing: say so instead.
  const unknown = [...visitors].filter((name) => !files[name])
  const problems: string[] = unknown.map((name) => `${name}: not in the build's list of files, so it couldn't be read`)
  for (const name of visitors) {
    for (const [module, later] of Object.entries(files[name] ?? {})) {
      if (ADMIN_MODULE.test(module)) problems.push(`${name}, which a visitor may get, holds /admin's ${module}`)
      if (ADMIN_ROUTE.test(module)) continue
      // A Set grows while it's looped over, so what is found here is read too.
      for (const file of closure(later.flatMap((id) => fileOf.get(id) ?? []))) visitors.add(file)
    }
  }
  return problems
}
