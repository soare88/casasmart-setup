import { sql } from 'drizzle-orm'
import { db } from '@/lib/db'

let utilityBillsTableReady: Promise<unknown> | undefined

export async function ensureUtilityBillsTable() {
  utilityBillsTableReady ??= (async () => {
    await db.transaction(async tx => {
      await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext('casasmart:utility-bills-schema-v1'))`)

      await tx.execute(sql`
        CREATE TABLE IF NOT EXISTS "utility_bill" (
          "id" text PRIMARY KEY,
          "householdId" text NOT NULL,
          "userId" text NOT NULL,
          "provider" text NOT NULL,
          "serviceType" text NOT NULL,
          "amount" numeric(12, 2) NOT NULL,
          "currency" text NOT NULL DEFAULT 'RON',
          "dueDate" text NOT NULL,
          "billingPeriod" text NOT NULL,
          "paid" boolean NOT NULL DEFAULT false,
          "paidAt" timestamp,
          "createdAt" timestamp NOT NULL DEFAULT now(),
          "updatedAt" timestamp NOT NULL DEFAULT now()
        )
      `)
      await tx.execute(sql`
        ALTER TABLE "utility_bill" ADD COLUMN IF NOT EXISTS "referenceEncrypted" text
      `)
      await tx.execute(sql`
        CREATE INDEX IF NOT EXISTS "utility_bill_household_due_idx"
        ON "utility_bill" ("householdId", "dueDate")
      `)
      await tx.execute(sql`
        CREATE UNIQUE INDEX IF NOT EXISTS "utility_bill_id_household_unique"
        ON "utility_bill" ("id", "householdId")
      `)
    })
  })()
  await utilityBillsTableReady
}
