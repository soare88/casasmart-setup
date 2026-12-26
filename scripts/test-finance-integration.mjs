import assert from 'node:assert/strict'
import { createServer } from 'node:net'
import { randomUUID } from 'node:crypto'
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
const socket = new PGLiteSocketServer({ db: database, port, host: '127.0.0.1', maxConnections: 4 })
let pool
try {
  await socket.start()
  process.env.DATABASE_URL = `postgresql://postgres:postgres@127.0.0.1:${port}/postgres`
  const finance = await import('../lib/db/finance.ts')
  const { db } = await import('../lib/db/index.ts')
  pool = db.$client

  await finance.setupFinance()
  const house = 'finance-home-' + randomUUID()
  const otherHouse = 'finance-home-' + randomUUID()
  const month = '2026-12'
  await finance.writeRow(house, {
    id: `${month}:cap:`, kind: 'cap', day: `${month}-01`, category: '', note: '', bani: 500000,
    source: 'manual',
  })
  await finance.writeRow(house, {
    id: randomUUID(), kind: 'expense', day: `${month}-05`, category: 'Alimente', note: 'Cumpărături', bani: 12550,
    source: 'manual',
  })
  await finance.writeRow(house, {
    id: `${month}:limit:alimente`, kind: 'limit', day: `${month}-01`, category: 'Alimente', note: '', bani: 200000,
    source: 'manual',
  })
  await finance.writeRow(otherHouse, {
    id: `${month}:cap:`, kind: 'cap', day: `${month}-01`, category: '', note: '', bani: 900000,
    source: 'manual',
  })

  const homeRows = await finance.yearRows(house, '2026')
  const otherRows = await finance.yearRows(otherHouse, '2026')
  assert.equal(homeRows.length, 3)
  assert.deepEqual(homeRows.map(row => row.kind).sort(), ['cap', 'expense', 'limit'])
  assert.equal(homeRows.find(row => row.kind === 'cap').bani, 500000)
  assert.equal(homeRows.find(row => row.kind === 'expense').bani, 12550)
  assert.equal(otherRows.length, 1)
  assert.equal(otherRows[0].bani, 900000)

  await finance.writeRow(house, {
    id: `${month}:cap:`, kind: 'cap', day: `${month}-01`, category: '', note: '', bani: 600000,
    source: 'manual',
  })
  const updatedRows = await finance.yearRows(house, '2026')
  assert.equal(updatedRows.find(row => row.kind === 'cap').bani, 600000)
  assert.equal((await finance.yearRows(otherHouse, '2026'))[0].bani, 900000)
  console.log('Finance integration passed with PostgreSQL WASM and isolated households.')
} finally {
  await pool?.end()
  await socket.stop()
  await database.close()
}
