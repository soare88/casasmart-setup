import { sql } from 'drizzle-orm'
import { db } from '@/lib/db'

let ready: Promise<unknown> | undefined
export function ensureVehiclesTable() {
  ready ??= (async () => {
    await db.execute(sql`
      CREATE TABLE IF NOT EXISTS household_vehicle (
        id text PRIMARY KEY, "householdId" text NOT NULL,
        name text NOT NULL, plate text NOT NULL DEFAULT '', fuel text NOT NULL,
        mileage integer NOT NULL CHECK (mileage >= 0),
        "itpDate" text, "rcaDate" text, "cascoDate" text, "vignetteDate" text,
        "updatedAt" timestamp NOT NULL DEFAULT now()
      )
    `)
    await db.execute(sql`CREATE INDEX IF NOT EXISTS household_vehicle_household_idx ON household_vehicle ("householdId")`)
    await db.execute(sql`
      CREATE TABLE IF NOT EXISTS vehicle_fuel_log (
        id text PRIMARY KEY, "vehicleId" text NOT NULL REFERENCES household_vehicle(id) ON DELETE CASCADE,
        km integer NOT NULL CHECK (km > 0), litres numeric(10, 3) NOT NULL CHECK (litres > 0),
        date text NOT NULL, "createdAt" timestamp NOT NULL DEFAULT now()
      )
    `)
    await db.execute(sql`CREATE INDEX IF NOT EXISTS vehicle_fuel_log_vehicle_idx ON vehicle_fuel_log ("vehicleId", date)`)
  })().catch(error => { ready = undefined; throw error })
  return ready
}
