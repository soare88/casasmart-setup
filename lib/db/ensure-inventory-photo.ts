import { sql } from 'drizzle-orm'
import { db } from '@/lib/db'

let inventoryPhotoColumnReady: Promise<unknown> | undefined

export async function ensureInventoryPhotoColumn() {
  inventoryPhotoColumnReady ??= db.transaction(async tx => {
    await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext('casasmart:inventory-columns-v1'))`)
    await tx.execute(sql`ALTER TABLE "inventory_item" ADD COLUMN IF NOT EXISTS "photo" text`)
  })
  await inventoryPhotoColumnReady
}
