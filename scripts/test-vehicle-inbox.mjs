import assert from 'node:assert/strict'
import { createServer } from 'node:net'
import { PGlite } from '@electric-sql/pglite'
import { PGLiteSocketServer } from '@electric-sql/pglite-socket'

const probe = createServer()
await new Promise(resolve => probe.listen(0, '127.0.0.1', resolve))
const port = probe.address().port
await new Promise(resolve => probe.close(resolve))
const database = await PGlite.create()
const socket = new PGLiteSocketServer({ db: database, port, host: '127.0.0.1' })
try {
  await socket.start()
  process.env.DATABASE_URL = 'postgresql://postgres:postgres@127.0.0.1:' + port + '/postgres'
  const { ensureVehiclesTable } = await import('../lib/db/ensure-vehicles.ts')
  const { ensureUtilityInbox } = await import('../lib/db/ensure-utility-inbox.ts')
  const { pool } = await import('../lib/db/index.ts')
  try {
    await ensureVehiclesTable()
    await ensureUtilityInbox()
    await database.query('INSERT INTO household_vehicle (id, "householdId", name, fuel, mileage) VALUES ($1,$2,$3,$4,$5)',
      ['vehicle-a', 'home-a', 'Mașină', 'benzină', 12345])
    await database.query('INSERT INTO vehicle_fuel_log (id, "vehicleId", km, litres, date) VALUES ($1,$2,$3,$4,$5)',
      ['log-a', 'vehicle-a', 500, 35, '2026-01-01'])
    const isolated = await database.query('SELECT id FROM household_vehicle WHERE "householdId" = $1', ['home-b'])
    assert.equal(isolated.rows.length, 0)
    await database.query('DELETE FROM household_vehicle WHERE id = $1', ['vehicle-a'])
    assert.equal((await database.query('SELECT id FROM vehicle_fuel_log')).rows.length, 0)
    await database.query('INSERT INTO utility_operator_connection (id, "householdId", "operatorKey", "serviceType", label, token) VALUES ($1,$2,$3,$4,$5,$6)',
      ['connection-a', 'home-a', 'engie', 'gas', 'Acasă', 'token-a'])
    const insert = 'INSERT INTO utility_inbox (id, "connectionId", "emailId", amount) VALUES ($1,$2,$3,$4) ON CONFLICT ("connectionId", "emailId") DO NOTHING RETURNING id'
    assert.equal((await database.query(insert, ['draft-a', 'connection-a', 'email-a', '10.00'])).rows.length, 1)
    assert.equal((await database.query(insert, ['draft-b', 'connection-a', 'email-a', '10.00'])).rows.length, 0)
    const foreign = await database.query('SELECT i.id FROM utility_inbox i JOIN utility_operator_connection c ON c.id = i."connectionId" WHERE c."householdId" = $1', ['home-b'])
    assert.equal(foreign.rows.length, 0)
    console.log('Vehicle and invoice inbox PostgreSQL checks passed.')
  } finally { await pool.end() }
} finally {
  await socket.stop()
  await database.close()
}
