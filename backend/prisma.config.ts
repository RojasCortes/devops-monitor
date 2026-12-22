import { config } from 'dotenv'
import { expand } from 'dotenv-expand'
import { defineConfig } from 'prisma/config'

// The project's single .env. Real environment variables take precedence over it.
expand(config({ path: '../.env', quiet: true }))

export default defineConfig({
  schema: 'prisma/schema.prisma',
  // Generating the client needs no database, so the URL may be missing.
  datasource: { url: process.env.DATABASE_URL ?? '' },
})
