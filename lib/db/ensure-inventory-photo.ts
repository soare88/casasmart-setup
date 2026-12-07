import { sql } from 'drizzle-orm'
import { db } from '@/lib/db'

let inventoryPhotoColumnReady: Promise<unknown> | undefined

export async function ensureInventoryPhotoColumn() {
  inventoryPhotoColumnReady ??= db.execute(sql`ALTER TABLE "inventory_item" ADD COLUMN IF NOT EXISTS "photo" text`)
  await inventoryPhotoColumnReady
}
