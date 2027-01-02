import { db } from '@/lib/db'
import { sql } from 'drizzle-orm'

let ready: Promise<void> | undefined

export async function ensureHouseholdCustomizationTable() {
  ready ??= (async () => {
    await db.transaction(async tx => {
      await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext('casasmart:customization-schema-v1'))`)

      await tx.execute(sql`CREATE TABLE IF NOT EXISTS household_customization (
        "householdId" text PRIMARY KEY,
        "accentId" text NOT NULL DEFAULT 'forest',
        "customCategories" jsonb NOT NULL DEFAULT '[]'::jsonb,
        "updatedAt" timestamp NOT NULL DEFAULT NOW()
      )`)
      await tx.execute(sql`CREATE TABLE IF NOT EXISTS user_customization (
        "userId" text PRIMARY KEY,
        "accentId" text NOT NULL DEFAULT 'forest',
        "fontScale" double precision NOT NULL DEFAULT 1,
        "updatedAt" timestamp NOT NULL DEFAULT NOW()
      )`)
      await tx.execute(sql`ALTER TABLE user_customization ADD COLUMN IF NOT EXISTS "fontScale" double precision NOT NULL DEFAULT 1`)
    })
  })().catch(error => { ready = undefined; throw error })
  return ready
}
