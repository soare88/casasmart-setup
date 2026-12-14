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
        "billId" text NOT NULL,
        "providerKey" text NOT NULL,
        "status" text NOT NULL DEFAULT 'pending'
          CHECK ("status" IN ('pending', 'processing', 'succeeded', 'failed', 'cancelled', 'expired', 'refunded')),
        "amount" numeric(12, 2) NOT NULL,
        "currency" text NOT NULL DEFAULT 'RON',
        "idempotencyKey" text NOT NULL UNIQUE,
        "providerReference" text,
        "providerEventId" text,
        "createdAt" timestamp NOT NULL DEFAULT now(),
        "updatedAt" timestamp NOT NULL DEFAULT now(),
        "confirmedAt" timestamp
      )
    `)
    await db.execute(sql`
      ALTER TABLE "utility_payment" DROP COLUMN IF EXISTS "checkoutUrl"
    `)
    await db.execute(sql`
      DO $cs$
      BEGIN
        IF EXISTS (
          SELECT 1
          FROM pg_constraint
          WHERE conname = 'utility_payment_bill_household_fk'
            AND conrelid = '"utility_payment"'::regclass
            AND pg_get_constraintdef(oid) ILIKE '%ON DELETE CASCADE%'
        ) THEN
          ALTER TABLE "utility_payment"
          DROP CONSTRAINT "utility_payment_bill_household_fk";
        END IF;
        IF NOT EXISTS (
          SELECT 1
          FROM pg_constraint
          WHERE conname = 'utility_payment_bill_household_fk'
            AND conrelid = '"utility_payment"'::regclass
        ) THEN
          ALTER TABLE "utility_payment"
          ADD CONSTRAINT "utility_payment_bill_household_fk"
          FOREIGN KEY ("billId", "householdId")
          REFERENCES "utility_bill" ("id", "householdId")
          ON DELETE RESTRICT;
        END IF;
      END
      $cs$
    `)
    await db.execute(sql`
      DO $cs$
      BEGIN
        IF NOT EXISTS (
          SELECT 1 FROM pg_constraint
          WHERE conname = 'utility_payment_positive_amount_check'
            AND conrelid = '"utility_payment"'::regclass
        ) THEN
          ALTER TABLE "utility_payment"
          ADD CONSTRAINT "utility_payment_positive_amount_check" CHECK ("amount" > 0);
        END IF;
        IF NOT EXISTS (
          SELECT 1 FROM pg_constraint
          WHERE conname = 'utility_payment_currency_check'
            AND conrelid = '"utility_payment"'::regclass
        ) THEN
          ALTER TABLE "utility_payment"
          ADD CONSTRAINT "utility_payment_currency_check" CHECK ("currency" ~ '^[A-Z]{3}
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
);
        END IF;
        IF NOT EXISTS (
          SELECT 1 FROM pg_constraint
          WHERE conname = 'utility_payment_provider_key_check'
            AND conrelid = '"utility_payment"'::regclass
        ) THEN
          ALTER TABLE "utility_payment"
          ADD CONSTRAINT "utility_payment_provider_key_check" CHECK (length(btrim("providerKey")) > 0);
        END IF;
        IF NOT EXISTS (
          SELECT 1 FROM pg_constraint
          WHERE conname = 'utility_payment_idempotency_key_check'
            AND conrelid = '"utility_payment"'::regclass
        ) THEN
          ALTER TABLE "utility_payment"
          ADD CONSTRAINT "utility_payment_idempotency_key_check" CHECK (length(btrim("idempotencyKey")) > 0);
        END IF;
      END
      $cs$
    `)
    await db.execute(sql`
      CREATE UNIQUE INDEX IF NOT EXISTS "utility_payment_bill_active_unique"
      ON "utility_payment" ("billId")
      WHERE "status" IN ('pending', 'processing')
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
