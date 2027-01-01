import { drizzle } from 'drizzle-orm/node-postgres'
import { Pool } from 'pg'
import * as schema from './schema'

const connectionString = process.env.DATABASE_URL?.replace(
  /([?&\\s]sslmode=)(prefer|require|verify-ca)(?=(&|\\s|#|$)/gi,
  '$1verify-full',
)

export const pool = new Pool({ connectionString })
export const db = drizzle(pool, { schema })
