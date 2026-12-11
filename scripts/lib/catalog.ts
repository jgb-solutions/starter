import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

type RootPackage = {
  catalog?: Record<string, string>
  workspaces?: string[] | { packages?: string[]; catalog?: Record<string, string> }
  [key: string]: unknown
}

/**
 * A dependency taken from the project's root catalog (`"catalog:"`), so every workspace that uses it
 * shares one version line. The root catalog gets `version` only when it doesn't list the package yet
 * (a project made before it moved there); a version it already has stays as it is.
 */
export function fromCatalog(target: string, name: string, version: string): 'catalog:' {
  const file = join(target, 'package.json')
  const pkg = JSON.parse(readFileSync(file, 'utf8')) as RootPackage
  // Bun reads the catalog from workspaces.catalog, or a top-level catalog in older files.
  let catalog: Record<string, string>
  if (pkg.catalog) catalog = pkg.catalog
  else {
    const workspaces = Array.isArray(pkg.workspaces) ? { packages: pkg.workspaces } : (pkg.workspaces ?? {})
    catalog = workspaces.catalog ?? {}
    pkg.workspaces = { ...workspaces, catalog }
  }
  if (!catalog[name]) {
    catalog[name] = version
    const sorted = Object.fromEntries(Object.entries(catalog).sort(([a], [b]) => a.localeCompare(b)))
    if (pkg.catalog) pkg.catalog = sorted
    else pkg.workspaces = { ...(pkg.workspaces as object), catalog: sorted }
    writeFileSync(file, JSON.stringify(pkg, null, 2) + '\n')
  }
  return 'catalog:'
}
