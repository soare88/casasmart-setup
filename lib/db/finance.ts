import { sql } from 'drizzle-orm'
import { db } from '@/lib/db'
import { ensureVehiclesTable } from './ensure-vehicles'
import { ensureUtilityBillsTable } from './ensure-utility-bills'
import type { Row } from '../finance'

let ready:Promise<unknown>|undefined
export async function setupFinance() {
  ready ??= ensureVehiclesTable().then(()=>ensureUtilityBillsTable()).then(()=>db.transaction(async tx=>{
    await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext('casasmart:family-finance-schema-v1'))`)
    await tx.execute(sql`
    CREATE TABLE IF NOT EXISTS family_finance (
      home text NOT NULL, id text NOT NULL, kind text NOT NULL, day text NOT NULL,
      category text NOT NULL, note text NOT NULL, bani bigint NOT NULL CHECK(bani>0),
      PRIMARY KEY(home,id)
    )
    `)
  })).catch(e=>{ready=undefined;throw e})
  await ready
}
export async function writeRow(home:string, r:Row) {
  await db.execute(sql`INSERT INTO family_finance (home,id,kind,day,category,note,bani)
    VALUES (${home},${r.id},${r.kind},${r.day},${r.category},${r.note},${r.bani})
    ON CONFLICT(home,id) DO UPDATE SET bani=excluded.bani,note=excluded.note,category=excluded.category
    WHERE family_finance.kind IN ('cap','goal','limit')`)
}
export async function removeRow(home:string,id:string) {
  await db.execute(sql`DELETE FROM family_finance WHERE home=${home} AND id=${id}`)
}
export async function yearRows(home:string, year:string) {
  const result=await db.execute<Row>(sql`
    SELECT id,kind,day,category,note,bani::float8 AS bani,'manual' AS source
    FROM family_finance WHERE home=${home} AND left(day,4)=${year}
    UNION ALL
    SELECT j.id,'expense',j.date,'Auto',v.name || ' · ' ||
      CASE WHEN j.kind='fuel' THEN 'Alimentare' ELSE 'Revizie' END,
      (j.cost*100)::float8,'auto'
    FROM vehicle_journal j JOIN household_vehicle v ON v.id=j."vehicleId"
    WHERE v."householdId"=${home} AND left(j.date,4)=${year} AND j.cost>0
    UNION ALL
    SELECT id,'expense',to_char("paidAt" AT TIME ZONE 'UTC' AT TIME ZONE 'Europe/Bucharest','YYYY-MM-DD'),
      'Utilități',provider,(amount*100)::float8,'bill'
    FROM utility_bill WHERE "householdId"=${home} AND paid AND currency='RON'
      AND to_char("paidAt" AT TIME ZONE 'UTC' AT TIME ZONE 'Europe/Bucharest','YYYY')=${year}
    ORDER BY day DESC, id`)
  return result.rows
}
