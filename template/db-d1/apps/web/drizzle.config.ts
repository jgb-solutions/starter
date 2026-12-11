import { defineConfig } from 'drizzle-kit'

/** Only used to generate migrations (`bun run db:generate`); cf applies them to D1 (`bun run db:migrate`). */
export default defineConfig({
  dialect: 'sqlite',
  schema: './src/db/schema.ts',
  out: './drizzle',
})
