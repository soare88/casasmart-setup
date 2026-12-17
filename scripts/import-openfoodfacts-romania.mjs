import { createReadStream } from 'node:fs'
import { createGunzip } from 'node:zlib'
import { createInterface } from 'node:readline'
import pg from 'pg'

const { Pool } = pg
const batchSize = 400
const source = 'open-food-facts-bulk'
const columns = ['barcode', 'name', 'brand', 'quantity', 'categories', 'productType', 'category', 'imageUrl', 'productUrl', 'source']

function usage() {
  console.log(`Usage:
  node scripts/import-openfoodfacts-romania.mjs --file <products.jsonl.gz> [--apply]

Without --apply, the script only counts and previews matching Romanian products.
With --apply, it upserts products into DATABASE_URL.product_catalog.
`)
}

function isRomanianProduct(product) {
  const tags = Array.isArray(product.countries_tags) ? product.countries_tags : []
  return tags.some((tag) => /^(?:en|ro):romania$/i.test(String(tag)))
}

function text(value, maximum = 500) {
  if (Array.isArray(value)) return value.map((item) => String(item ?? '').trim()).filter(Boolean).join(', ').slice(0, maximum)
  return String(value ?? '').trim().slice(0, maximum)
}

function toCatalogProduct(product) {
  const barcode = String(product.code ?? '').replace(/\D/g, '')
  if (!/^(?:\d{8}|\d{12}|\d{13}|\d{14})$/.test(barcode)) return null

  const name = text(product.product_name_ro || product.product_name, 200)
  if (!name) return null

  const productType = text(product.product_type, 40).toLowerCase()
  const category = productType === 'food' ? 'Alimente' : productType === 'beauty' ? 'Igienă' : 'Altele'
  const categories = Array.isArray(product.categories_tags)
    ? product.categories_tags
        .map((tag) => String(tag ?? '').replace(/^[a-z]{2}:/i, '').replace(/-/g, ' ').trim())
        .filter(Boolean)
        .slice(0, 12)
        .join(', ')
    : text(product.categories, 500).split(',').map((item) => item.trim()).filter(Boolean).slice(0, 12).join(', ')

  return {
    barcode,
    name,
    brand: text(product.brands, 200),
    quantity: text(product.quantity, 100),
    categories: categories.slice(0, 500),
    productType: productType === 'food' ? 'Aliment' : productType === 'beauty' ? 'Produs de igienă sau cosmetic' : productType === 'petfood' ? 'Hrană pentru animale' : 'Produs',
    category,
    imageUrl: '',
    productUrl: `https://world.openfoodfacts.org/product/${barcode}`,
    source,
  }
}

async function ensureProductCatalogTable(pool) {
  await pool.query(`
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
}

async function upsertBatch(pool, batch) {
  if (!batch.length) return 0
  const values = []
  const params = []
  for (const product of batch) {
    const start = params.length + 1
    params.push(...columns.map((column) => product[column]))
    values.push(`(${columns.map((_, index) => `$${start + index}`).join(', ')})`)
  }

  const update = columns
    .filter((column) => !['barcode', 'source', 'imageUrl'].includes(column))
    .map((column) => `"${column}" = EXCLUDED."${column}"`)
    .concat('"source" = EXCLUDED."source"', '"updatedAt" = now()')
    .join(', ')

  const result = await pool.query(
    `INSERT INTO "product_catalog" (${columns.map((column) => `"${column}"`).join(', ')})
     VALUES ${values.join(', ')}
     ON CONFLICT ("barcode") DO UPDATE SET ${update}
     WHERE "product_catalog"."source" IN ('open-food-facts-bulk', 'open-food-facts-ro-seed')`,
    params,
  )
  return result.rowCount ?? 0
}

async function main() {
  if (process.argv.includes('--help') || process.argv.includes('-h')) {
    usage()
    return
  }

  const fileIndex = process.argv.indexOf('--file')
  const filePath = fileIndex >= 0 ? process.argv[fileIndex + 1] : ''
  const apply = process.argv.includes('--apply')
  if (!filePath || filePath.startsWith('--')) {
    usage()
    process.exitCode = 1
    return
  }

  if (apply && !process.env.DATABASE_URL) {
    throw new Error('DATABASE_URL este necesar numai când rulezi cu --apply.')
  }

  let pool
  if (apply) {
    pool = new Pool({ connectionString: process.env.DATABASE_URL })
    await ensureProductCatalogTable(pool)
  }

  const file = createReadStream(filePath)
  const input = /\.gz$/i.test(filePath) ? file.pipe(createGunzip()) : file
  const lines = createInterface({ input, crlfDelay: Infinity })
  let lineCount = 0
  let malformed = 0
  let romanian = 0
  let eligible = 0
  let written = 0
  let batch = []
  const preview = []

  try {
    for await (const line of lines) {
      if (!line.trim()) continue
      lineCount += 1
      let product
      try {
        product = JSON.parse(line)
      } catch {
        malformed += 1
        continue
      }

      if (!isRomanianProduct(product)) continue
      romanian += 1
      const catalogProduct = toCatalogProduct(product)
      if (!catalogProduct) continue
      eligible += 1
      if (preview.length < 5) preview.push({ barcode: catalogProduct.barcode, name: catalogProduct.name })

      if (apply) {
        batch.push(catalogProduct)
        if (batch.length >= batchSize) {
          written += await upsertBatch(pool, batch)
          batch = []
        }
      }

      if (lineCount % 250000 === 0) {
        console.log(`Citite ${lineCount.toLocaleString('ro-RO')} înregistrări; ${eligible.toLocaleString('ro-RO')} produse românești eligibile.`)
      }
    }

    if (apply && batch.length) written += await upsertBatch(pool, batch)

    console.log(JSON.stringify({
      mode: apply ? 'apply' : 'dry-run',
      lines: lineCount,
      malformed,
      romanianProducts: romanian,
      eligibleProducts: eligible,
      written,
      preview,
    }, null, 2))
  } finally {
    lines.close()
    if (pool) await pool.end()
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : 'Importul catalogului a eșuat.')
  process.exitCode = 1
})
