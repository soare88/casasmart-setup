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
const socket = new PGLiteSocketServer({ db: database, port, host: '127.0.0.1', maxConnections: 8 })
let pool
await socket.start()
process.env.DATABASE_URL = `postgresql://postgres:postgres@127.0.0.1:${port}/postgres`
process.env.CASASMART_DB_POOL_MAX = '8'
const moduleUrl = new URL('../lib/db/ensure-household-customization.ts', import.meta.url)
const [firstInstance, secondInstance] = await Promise.all([
  import(`${moduleUrl.href}?instance=first`),
  import(`${moduleUrl.href}?instance=second`),
])
pool = (await import('../lib/db/index.ts')).pool

after(async () => {
  await pool?.end()
  await socket.stop()
  await database.close()
})

test('concurrent application instances initialize customization tables safely', async () => {
  await Promise.all([
    firstInstance.ensureHouseholdCustomizationTable(),
    secondInstance.ensureHouseholdCustomizationTable(),
  ])
  const result = await database.query(`
    SELECT to_regclass('public.household_customization') AS household,
      to_regclass('public.user_customization') AS user
  `)
  assert.equal(result.rows[0].household, 'household_customization')
  assert.equal(result.rows[0].user, 'user_customization')
})

