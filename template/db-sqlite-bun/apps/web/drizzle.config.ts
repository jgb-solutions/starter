import { defineConfig } from 'drizzle-kit'

/** Generates migrations (`bun run db:generate`); the server applies them at start (src/db/index.ts). */
export default defineConfig({
  dialect: 'sqlite',
  schema: './src/db/schema.ts',
  out: './drizzle',
  dbCredentials: { url: process.env.DATABASE_PATH ?? 'data/app.sqlite' },
})
