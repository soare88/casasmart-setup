import { randomBytes } from 'node:crypto'
import { spawn } from 'node:child_process'
import { createServer } from 'node:net'
import { fileURLToPath } from 'node:url'
import { PGlite } from '@electric-sql/pglite'
import { PGLiteSocketServer } from '@electric-sql/pglite-socket'

async function freePort() {
  const server = createServer()
  await new Promise((resolve, reject) => server.once('error', reject).listen(0, '127.0.0.1', resolve))
  const port = server.address().port
  await new Promise(resolve => server.close(resolve))
  return port
}

if (process.env.NODE_ENV === 'production' || process.env.DATABASE_URL || process.env.VERCEL || process.env.VERCEL_ENV) {
  throw new Error('Demonstrația cere baze temporare și nu poate porni cu DATABASE_URL sau NODE_ENV=production.')
}

const root = fileURLToPath(new URL('../', import.meta.url))
const database = await PGlite.create()
const dbPort = await freePort()
const appPort = process.env.CASASMART_DEMO_PORT ? Number(process.env.CASASMART_DEMO_PORT) : await freePort()
if (!Number.isInteger(appPort) || appPort < 1 || appPort > 65535) throw new Error('Port demo invalid.')
const socket = new PGLiteSocketServer({ db: database, port: dbPort, host: '127.0.0.1', maxConnections: 10 })
let app
let closing = false
try {
  await database.exec([
    'CREATE TABLE "user" (id text PRIMARY KEY, name text NOT NULL, email text UNIQUE NOT NULL, "emailVerified" boolean DEFAULT false, image text, "createdAt" timestamp DEFAULT now(), "updatedAt" timestamp DEFAULT now())',
    'CREATE TABLE session (id text PRIMARY KEY, "expiresAt" timestamp NOT NULL, token text UNIQUE NOT NULL, "createdAt" timestamp DEFAULT now(), "updatedAt" timestamp DEFAULT now(), "ipAddress" text, "userAgent" text, "userId" text NOT NULL)',
    'CREATE TABLE account (id text PRIMARY KEY, "accountId" text NOT NULL, "providerId" text NOT NULL, "userId" text NOT NULL, "accessToken" text, "refreshToken" text, "idToken" text, "accessTokenExpiresAt" timestamp, "refreshTokenExpiresAt" timestamp, scope text, password text, "createdAt" timestamp DEFAULT now(), "updatedAt" timestamp DEFAULT now())',
    'CREATE TABLE verification (id text PRIMARY KEY, identifier text NOT NULL, value text NOT NULL, "expiresAt" timestamp NOT NULL, "createdAt" timestamp DEFAULT now(), "updatedAt" timestamp DEFAULT now())',
    'CREATE TABLE household (id text PRIMARY KEY, "userId" text NOT NULL, name text NOT NULL, "createdAt" timestamp DEFAULT now())',
    'CREATE TABLE household_member (id text PRIMARY KEY, "householdId" text NOT NULL, "userId" text NOT NULL, role text NOT NULL, "joinedAt" timestamp DEFAULT now())',
    'CREATE TABLE inventory_item (id text PRIMARY KEY, "householdId" text NOT NULL, "userId" text NOT NULL, name text NOT NULL, category text, quantity numeric, unit text, minimum numeric, barcode text, photo text, "updatedAt" timestamp DEFAULT now(), "createdAt" timestamp DEFAULT now())',
    'CREATE TABLE shopping_item (id text PRIMARY KEY, "householdId" text NOT NULL, "userId" text NOT NULL, name text, quantity numeric, unit text, "estimatedPrice" numeric, checked boolean, "createdAt" timestamp DEFAULT now())',
  ].join(';'))
  await socket.start()
  const origin = 'http://127.0.0.1:' + appPort
  app = spawn(process.execPath, ['node_modules/next/dist/bin/next', 'start', '--hostname', '127.0.0.1', '-p', String(appPort)], {
    cwd: root,
    env: { ...process.env, NODE_ENV: 'production', DATABASE_URL: 'postgresql://postgres:postgres@127.0.0.1:' + dbPort + '/postgres',
      BETTER_AUTH_URL: origin, BETTER_AUTH_SECRET: randomBytes(32).toString('hex'), CASASMART_PUBLIC_ACCESS: 'true',
      CASASMART_LOCAL_DEMO_MODE: 'true',
      UTILITY_BILL_REFERENCE_KEY: randomBytes(32).toString('base64'),
      UTILITY_PAYMENT_TOKEN_KEY: randomBytes(32).toString('base64'),
      SMARTPAY_CHECKOUT_ENABLED: 'false', SMARTPAY_RECONCILIATION_ENABLED: 'false', NEXT_TELEMETRY_DISABLED: '1' },
    stdio: ['ignore', 'pipe', 'pipe'],
  })
  app.stdout.on('data', chunk => process.stdout.write(chunk))
  app.stderr.on('data', chunk => process.stderr.write(chunk))
  app.on('error', error => console.error('Nu am putut porni Next.js:', error.message))
  app.on('exit', (code, signal) => {
    if (!closing) console.error('Procesul Next.js s-a oprit neașteptat.', { code, signal })
    if (!closing) void shutdown(code || 1)
  })
  async function shutdown(code = 0) {
    if (closing) return
    closing = true
    if (app && app.exitCode === null) app.kill()
    await socket.stop()
    await database.close()
    process.exitCode = code
  }
  process.on('SIGINT', () => { void shutdown() })
  process.on('SIGTERM', () => { void shutdown() })
  console.log('Demo CasaSmart local, cu PostgreSQL temporar în memorie: ' + origin)
  console.log('Creează un cont de test. La oprire, conturile și datele demo se șterg.')
  for (let attempt = 0; attempt < 40; attempt++) {
    if (app.exitCode !== null) throw new Error('Next.js nu a rămas pornit.')
    try {
      const response = await fetch(origin + '/manifest.webmanifest', { signal: AbortSignal.timeout(1000) })
      if (response.ok) break
    } catch { if (attempt === 39) throw new Error('Serverul demo nu a devenit disponibil.') }
    await new Promise(resolve => setTimeout(resolve, 250))
  }
} catch (error) {
  await socket.stop().catch(() => {})
  await database.close()
  app?.kill()
  throw error
}
