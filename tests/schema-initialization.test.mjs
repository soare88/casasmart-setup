import assert from 'node:assert/strict'
import { after, test } from 'node:test'
import { createServer } from 'node:net'
import { PGlite } from '@electric-sql/pglite'
import { PGLiteSocketServer } from '@electric-sql/pglite-socket'

async function freePort() {
  const server = createServer()
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve))
  const port = server.address().port
  await new Promise(resolve => server.close(resolve))
  return port
}

const database = await PGlite.create()
const port = await freePort()
const socket = new PGLiteSocketServer({ db: database, port, host: '127.0.0.1', maxConnections: 20 })
let pool
await socket.start()
process.env.DATABASE_URL = `postgresql://postgres:postgres@127.0.0.1:${port}/postgres`
process.env.CASASMART_DB_POOL_MAX = '20'
process.env.CASASMART_DB_POOL_MAX_USES = '1'
await database.exec('CREATE TABLE inventory_item (id text PRIMARY KEY)')
const schemaModules = [
  '../lib/db/ensure-household-customization.ts',
  '../lib/db/ensure-utility-bills.ts',
  '../lib/db/ensure-utility-payments.ts',
  '../lib/db/ensure-vehicles.ts',
  '../lib/db/ensure-product-catalog.ts',
  '../lib/db/ensure-inventory-photo.ts',
  '../lib/db/finance.ts',
  '../lib/db/ensure-utility-inbox.ts',
]
const moduleInstances = await Promise.all(schemaModules.flatMap((path, index) => {
  const moduleUrl = new URL(path, import.meta.url)
  return [
    import(`${moduleUrl.href}?instance=${index}-first`),
    import(`${moduleUrl.href}?instance=${index}-second`),
  ]
}))
const schemaInstances = schemaModules.map((_, index) => [moduleInstances[index * 2], moduleInstances[index * 2 + 1]])
pool = (await import('../lib/db/index.ts')).pool

after(async () => {
  await pool?.end()
  await socket.stop()
  await database.close()
})

test('concurrent application instances initialize schema helpers safely', async () => {
  const methods = [
    'ensureHouseholdCustomizationTable',
    'ensureUtilityBillsTable',
    'ensureUtilityPaymentsTable',
    'ensureVehiclesTable',
    'ensureProductCatalogTable',
    'ensureInventoryPhotoColumn',
    'setupFinance',
    'ensureUtilityInbox',
  ]
  await Promise.all([
    ...schemaInstances.flatMap(([first, second], index) => [
      first[methods[index]](),
      second[methods[index]](),
    ]),
  ])
  const result = await database.query(`
    SELECT to_regclass('public.household_customization') AS household,
      to_regclass('public.user_customization') AS user,
      to_regclass('public.utility_bill') AS bill,
      to_regclass('public.utility_payment') AS payment,
      to_regclass('public.household_vehicle') AS vehicle,
      to_regclass('public.vehicle_fuel_log') AS fuel,
      to_regclass('public.vehicle_journal') AS journal,
      to_regclass('public.product_catalog') AS products,
      to_regclass('public.family_finance') AS finance,
      to_regclass('public.utility_operator_connection') AS operator_connection,
      to_regclass('public.utility_inbox') AS inbox
  `)
  assert.equal(result.rows[0].household, 'household_customization')
  assert.equal(result.rows[0].user, 'user_customization')
  assert.equal(result.rows[0].bill, 'utility_bill')
  assert.equal(result.rows[0].payment, 'utility_payment')
  assert.equal(result.rows[0].vehicle, 'household_vehicle')
  assert.equal(result.rows[0].fuel, 'vehicle_fuel_log')
  assert.equal(result.rows[0].journal, 'vehicle_journal')
  assert.equal(result.rows[0].products, 'product_catalog')
  assert.equal(result.rows[0].finance, 'family_finance')
  assert.equal(result.rows[0].operator_connection, 'utility_operator_connection')
  assert.equal(result.rows[0].inbox, 'utility_inbox')
})

