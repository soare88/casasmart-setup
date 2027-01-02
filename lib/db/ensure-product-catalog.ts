import { inArray, sql } from 'drizzle-orm'
import { db } from '@/lib/db'
import { productCatalog } from '@/lib/db/schema'
import { romanianProductSeed } from '@/lib/data/romanian-product-seed'
import { romanianCategorySeed } from '@/lib/data/romanian-category-seed'

const seedSource = 'open-food-facts-ro-seed'
let productCatalogTableReady: Promise<void> | undefined

async function prepareProductCatalog() {
  await db.transaction(async tx => {
    await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext('casasmart:product-catalog-schema-v1'))`)
  await tx.execute(sql`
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

  // Fill missing entries without replacing products already in the catalog.
  const codes = [...romanianProductSeed, ...romanianCategorySeed].map(([barcode]) => barcode)
  const existing = await tx.select({ barcode: productCatalog.barcode }).from(productCatalog)
    .where(inArray(productCatalog.barcode, codes))
  const existingCodes = new Set(existing.map((item) => item.barcode))
  const missing = [
    ...romanianProductSeed.map(([barcode, name, brand, beer]) => ({ barcode, name, brand, categories: beer ? 'bere, beer' : '' })),
    ...romanianCategorySeed.map(([barcode, name, brand, tag]) => ({ barcode, name, brand, categories: tag === 'bere' ? 'bere, beer' : 'salam, salami' })),
  ].filter(({ barcode }) => !existingCodes.has(barcode))
  if (!missing.length) return

  await tx.insert(productCatalog).values(missing.map(({ barcode, name, brand, categories }) => ({
    barcode, name, brand, categories,
    productType: 'Aliment',
    category: 'Alimente',
    productUrl: `https://world.openfoodfacts.org/product/${barcode}`,
    source: seedSource,
  }))).onConflictDoNothing()
  })
}

export async function ensureProductCatalogTable() {
  productCatalogTableReady ??= prepareProductCatalog().catch((error: unknown) => {
    productCatalogTableReady = undefined
    throw error
  })
  await productCatalogTableReady
}
