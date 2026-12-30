import { expect, test } from 'bun:test'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { checkMigrations, destructive } from './check-migrations'

test("this project's migrations only add (or say why not)", () => {
  expect(checkMigrations(join(fileURLToPath(new URL('.', import.meta.url)), '../drizzle'))).toEqual([])
})

test('flags every way of removing or renaming', () => {
  for (const sql of [
    'DROP TABLE `items`;',
    'ALTER TABLE items DROP COLUMN name;',
    'alter table items drop name;',
    'ALTER TABLE `__new_items` RENAME TO `items`;',
    'ALTER TABLE items RENAME COLUMN a TO b;',
    'CREATE TABLE a (id);--> statement-breakpoint\nDROP INDEX `a_idx`;',
  ])
    expect(destructive(sql)).toHaveLength(1)
})

test('ignores the words in comments, strings and names', () => {
  expect(destructive("-- DROP TABLE a\n/* rename */\nINSERT INTO t (`drop`) VALUES ('rename; DROP');")).toEqual([])
})

test('a file can allow it, with a reason', () => {
  expect(destructive('-- destructive-allowed: unused since the last release\nDROP TABLE a;')).toEqual([])
  expect(destructive('-- destructive-allowed:\nDROP TABLE a;')).toHaveLength(1)
})
