import { drizzle } from 'drizzle-orm/node-postgres'
import { Pool } from 'pg'
import * as schema from './schema'

const poolMax = Number(process.env.CASASMART_DB_POOL_MAX ?? 10)
const poolMaxUses = Number(process.env.CASASMART_DB_POOL_MAX_USES ?? 0)
export const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  max: Number.isInteger(poolMax) && poolMax > 0 ? Math.min(poolMax, 50) : 10,
  ...(Number.isInteger(poolMaxUses) && poolMaxUses > 0 ? { maxUses: poolMaxUses } : {}),
})
export const db = drizzle(pool, { schema })
