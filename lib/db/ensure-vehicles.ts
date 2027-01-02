import { sql } from 'drizzle-orm'
import { db } from '@/lib/db'

let ready: Promise<unknown> | undefined
export function ensureVehiclesTable() {
  ready ??= (async () => {
    await db.transaction(async tx => {
      await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext('casasmart:vehicles-schema-v1'))`)
          await tx.execute(sql`
      CREATE TABLE IF NOT EXISTS household_vehicle (
        id text PRIMARY KEY, "householdId" text NOT NULL,
        name text NOT NULL, plate text NOT NULL DEFAULT '', fuel text NOT NULL,
        mileage integer NOT NULL CHECK (mileage >= 0),
        "itpDate" text, "rcaDate" text, "cascoDate" text, "vignetteDate" text,
        "updatedAt" timestamp NOT NULL DEFAULT now()
      )
    `)
    await tx.execute(sql`CREATE INDEX IF NOT EXISTS household_vehicle_household_idx ON household_vehicle ("householdId")`)
    await tx.execute(sql`
      CREATE TABLE IF NOT EXISTS vehicle_fuel_log (
        id text PRIMARY KEY, "vehicleId" text NOT NULL REFERENCES household_vehicle(id) ON DELETE CASCADE,
        km integer NOT NULL CHECK (km > 0), litres numeric(10, 3) NOT NULL CHECK (litres > 0),
        date text NOT NULL, "createdAt" timestamp NOT NULL DEFAULT now()
      )
    `)
    await tx.execute(sql`CREATE INDEX IF NOT EXISTS vehicle_fuel_log_vehicle_idx ON vehicle_fuel_log ("vehicleId", date)`)
    await tx.execute(sql`CREATE TABLE IF NOT EXISTS vehicle_journal (
      id text PRIMARY KEY, "vehicleId" text NOT NULL REFERENCES household_vehicle(id) ON DELETE CASCADE,
      kind text NOT NULL, date text NOT NULL, km integer NOT NULL, amount numeric(10,3),
      unit text NOT NULL, cost numeric(10,2), note text NOT NULL, "nextKm" integer, "nextDate" text NOT NULL,
      created timestamp NOT NULL DEFAULT now()
    )`)
    await tx.execute(sql`CREATE INDEX IF NOT EXISTS vehicle_journal_idx ON vehicle_journal ("vehicleId", date)`)
    })
  })().catch(error => { ready = undefined; throw error })
  return ready
}
