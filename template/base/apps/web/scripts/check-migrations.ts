/**
 * Migrations only add. A rollback puts older code on the newer database, so a migration that drops
 * or renames something would break it: remove a column or table in a later release than the code
 * that stopped using it. This flags every DROP and RENAME in drizzle/*.sql, so in CI too
 * (check-migrations.test.ts).
 *
 * To allow one on purpose, put a line with the reason in that migration file:
 *
 *   -- destructive-allowed: no released code has read this column since <commit or date>
 */
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

/** Comments, strings and quoted names, where the words DROP and RENAME change nothing. */
const NOT_SQL = /--[^\n]*|\/\*[\s\S]*?\*\/|'(?:[^']|'')*'|"(?:[^"]|"")*"|`[^`]*`|\[[^\]]*\]/g
const ALLOWED = /^[ \t]*--[ \t]*destructive-allowed:[ \t]*\S.*$/m

/** The DROP and RENAME statements in one migration, unless the file says they are meant. */
export function destructive(sql: string): string[] {
  if (ALLOWED.test(sql)) return []
  const code = sql.replace(NOT_SQL, (part) => (part.startsWith('-') || part.startsWith('/') ? ' ' : ' x '))
  return code
    .split(';')
    .filter((statement) => /\b(DROP|RENAME)\b/i.test(statement))
    .map((statement) => statement.replace(/\s+/g, ' ').trim().slice(0, 80))
}

export function checkMigrations(dir: string): string[] {
  return readdirSync(dir)
    .filter((file) => file.endsWith('.sql'))
    .sort()
    .flatMap((file) => destructive(readFileSync(join(dir, file), 'utf8')).map((statement) => `${file}: ${statement}`))
}
