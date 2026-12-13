import { sql } from 'drizzle-orm'
import { db } from '@/lib/db'
import { ensureUtilityBillsTable } from '@/lib/db/ensure-utility-bills'

let utilityPaymentsTableReady: Promise<unknown> | undefined

export async function ensureUtilityPaymentsTable() {
  utilityPaymentsTableReady ??= (async () => {
    await ensureUtilityBillsTable()
    await db.execute(sql`
      CREATE TABLE IF NOT EXISTS "utility_payment" (
        "id" text PRIMARY KEY,
        "householdId" text NOT NULL,
        "billId" text NOT NULL REFERENCES "utility_bill"("id") ON DELETE CASCADE,
        "providerKey" text NOT NULL,
        "status" text NOT NULL DEFAULT 'pending'
          CHECK ("status" IN ('pending', 'processing', 'succeeded', 'failed', 'cancelled', 'expired', 'refunded')),
        "amount" numeric(12, 2) NOT NULL,
        "currency" text NOT NULL DEFAULT 'RON',
        "idempotencyKey" text NOT NULL UNIQUE,
        "providerReference" text,
        "providerEventId" text,
        "checkoutUrl" text,
        "createdAt" timestamp NOT NULL DEFAULT now(),
        "updatedAt" timestamp NOT NULL DEFAULT now(),
        "confirmedAt" timestamp
      )
    `)
    await db.execute(sql`
      CREATE UNIQUE INDEX IF NOT EXISTS "utility_payment_provider_ref_unique"
      ON "utility_payment" ("providerKey", "providerReference")
    `)
    await db.execute(sql`
      CREATE UNIQUE INDEX IF NOT EXISTS "utility_payment_provider_event_unique"
      ON "utility_payment" ("providerKey", "providerEventId")
    `)
    await db.execute(sql`
      CREATE INDEX IF NOT EXISTS "utility_payment_household_created_idx"
      ON "utility_payment" ("householdId", "createdAt")
    `)
    await db.execute(sql`
      CREATE INDEX IF NOT EXISTS "utility_payment_bill_created_idx"
      ON "utility_payment" ("billId", "createdAt")
    `)
  })()
  await utilityPaymentsTableReady
}
