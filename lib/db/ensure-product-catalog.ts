import { sql } from 'drizzle-orm'
import { db } from '@/lib/db'

let productCatalogTableReady: Promise<unknown> | undefined

export async function ensureProductCatalogTable() {
  productCatalogTableReady ??= db.execute(sql`
    CREATE TABLE IF NOT EXISTS "product_catalog" (
      "barcode" text PRIMARY KEY,
      "name" text NOT NULL,
      "brand" text NOT NULL DEFAULT '',
      "quantity" text NOT NULL DEFAULT '',
      "categories" text NOT NULL DEFAULT '',
      "productType" text NOT NULL DEFAULT 'Produs',
      "category" text NOT NULL DEFAULT 'Altele',
      "imageUrl" text NOT NULL DEFAULT '',
      "productUrl" text NOT NULL DEFAULT '',
      "source" text NOT NULL DEFAULT 'open-food-facts',
      "createdAt" timestamp NOT NULL DEFAULT now(),
      "updatedAt" timestamp NOT NULL DEFAULT now()
    )
  `)
  await productCatalogTableReady
}
