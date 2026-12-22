import { config } from 'dotenv'
import { expand } from 'dotenv-expand'
import { execSync } from 'node:child_process'

/** Prepares the database of the tests, next to the development one. Set TEST_DATABASE_URL to use another. */
export default function setup() {
  expand(config({ path: '../.env', quiet: true }))
  if (!process.env.TEST_DATABASE_URL) {
    const url = new URL(process.env.DATABASE_URL ?? '')
    url.pathname += '_test'
    process.env.TEST_DATABASE_URL = url.href
  }
  // Creates the database if it does not exist.
  execSync('npx prisma migrate deploy', {
    env: { ...process.env, DATABASE_URL: process.env.TEST_DATABASE_URL },
    stdio: 'pipe',
  })
}
