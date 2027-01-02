import { sql } from 'drizzle-orm'
import { db } from '@/lib/db'

let ready: Promise<unknown> | undefined
export function ensureUtilityInbox() {
  ready ??= db.transaction(async tx => {
    await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext('casasmart:utility-inbox-schema-v1'))`)
    await tx.execute(sql`CREATE TABLE IF NOT EXISTS utility_operator_connection (
      id text PRIMARY KEY, "householdId" text NOT NULL, "operatorKey" text NOT NULL,
      "serviceType" text NOT NULL, label text NOT NULL, token text NOT NULL UNIQUE,
      active boolean NOT NULL DEFAULT true, "createdAt" timestamp NOT NULL DEFAULT now()
    )`)
    await tx.execute(sql`CREATE INDEX IF NOT EXISTS utility_connection_household_idx
      ON utility_operator_connection ("householdId")`)
    await tx.execute(sql`CREATE TABLE IF NOT EXISTS utility_inbox (
      id text PRIMARY KEY, "connectionId" text NOT NULL REFERENCES utility_operator_connection(id),
      "emailId" text NOT NULL, amount text, "dueDate" text, "billingPeriod" text,
      status text NOT NULL DEFAULT 'pending', "createdAt" timestamp NOT NULL DEFAULT now(),
      UNIQUE ("connectionId", "emailId")
    )`)
  }).catch(error => { ready = undefined; throw error })
  return ready
}
