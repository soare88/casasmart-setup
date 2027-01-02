import assert from 'node:assert/strict'
import { randomBytes, randomUUID } from 'node:crypto'
import { spawn } from 'node:child_process'
import { createServer } from 'node:net'
import { fileURLToPath } from 'node:url'
import { readFile } from 'node:fs/promises'
import { PGlite } from '@electric-sql/pglite'
import { PGLiteSocketServer } from '@electric-sql/pglite-socket'
import { runPublicSmoke } from './smoke-public.mjs'
import { testUtilityPdf } from './test-utility-pdf-browser.mjs'
import { testBarcodeCamera } from './test-barcode-camera-browser.mjs'

async function freePort() {
  const server = createServer()
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve))
  const port = server.address().port
  await new Promise(resolve => server.close(resolve))
  return port
}
const root = fileURLToPath(new URL('../', import.meta.url))
const db = await PGlite.create()
const dbPort = await freePort(), appPort = await freePort()
const socket = new PGLiteSocketServer({ db, port: dbPort, host: '127.0.0.1', maxConnections: 20 })
let child
try {
  await db.exec(`
    CREATE TABLE "user" (id text PRIMARY KEY, name text NOT NULL, email text UNIQUE NOT NULL, "emailVerified" boolean DEFAULT false, image text, "createdAt" timestamp DEFAULT now(), "updatedAt" timestamp DEFAULT now());
    CREATE TABLE session (id text PRIMARY KEY, "expiresAt" timestamp NOT NULL, token text UNIQUE NOT NULL, "createdAt" timestamp DEFAULT now(), "updatedAt" timestamp DEFAULT now(), "ipAddress" text, "userAgent" text, "userId" text NOT NULL);
    CREATE TABLE account (id text PRIMARY KEY, "accountId" text NOT NULL, "providerId" text NOT NULL, "userId" text NOT NULL, "accessToken" text, "refreshToken" text, "idToken" text, "accessTokenExpiresAt" timestamp, "refreshTokenExpiresAt" timestamp, scope text, password text, "createdAt" timestamp DEFAULT now(), "updatedAt" timestamp DEFAULT now());
    CREATE TABLE verification (id text PRIMARY KEY, identifier text NOT NULL, value text NOT NULL, "expiresAt" timestamp NOT NULL, "createdAt" timestamp DEFAULT now(), "updatedAt" timestamp DEFAULT now());
    CREATE TABLE household (id text PRIMARY KEY, "userId" text NOT NULL, name text NOT NULL, "createdAt" timestamp DEFAULT now());
    CREATE TABLE household_member (id text PRIMARY KEY, "householdId" text NOT NULL, "userId" text NOT NULL, role text NOT NULL, "joinedAt" timestamp DEFAULT now());
    CREATE TABLE inventory_item (id text PRIMARY KEY, "householdId" text NOT NULL, "userId" text NOT NULL, name text NOT NULL, category text, quantity numeric, unit text, minimum numeric, barcode text, photo text, "updatedAt" timestamp DEFAULT now(), "createdAt" timestamp DEFAULT now());
    CREATE TABLE shopping_item (id text PRIMARY KEY, "householdId" text NOT NULL, "userId" text NOT NULL, name text, quantity numeric, unit text, "estimatedPrice" numeric, checked boolean, "createdAt" timestamp DEFAULT now());
  `)
  await socket.start()
  const origin = 'http://127.0.0.1:' + appPort
  child = spawn(process.execPath, ['node_modules/next/dist/bin/next', 'start', '-p', String(appPort)], {
    cwd: root, env: { ...process.env, NODE_ENV: 'production', CASASMART_PUBLIC_ACCESS: 'true',
      CASASMART_LOCAL_DEMO_MODE: 'true',
      DATABASE_URL: 'postgresql://postgres:postgres@127.0.0.1:' + dbPort + '/postgres',
      BETTER_AUTH_URL: origin, BETTER_AUTH_SECRET: randomBytes(32).toString('hex'),
      CASASMART_DB_POOL_MAX: '10', CASASMART_DB_POOL_MAX_USES: '1', NEXT_TELEMETRY_DISABLED: '1' },
    stdio: ['ignore', 'pipe', 'pipe'],
  })
  let logs = ''
  child.stdout.on('data', chunk => { logs = (logs + chunk).slice(-6000) })
  child.stderr.on('data', chunk => { logs = (logs + chunk).slice(-6000) })
  let ready = false
  for (let i = 0; i < 80; i++) {
    if (child.exitCode !== null) throw new Error('Next stopped: ' + logs)
    try { await fetch(origin + '/manifest.webmanifest'); ready = true; break } catch {}
    await new Promise(resolve => setTimeout(resolve, 250))
  }
  if (!ready) throw new Error('Next did not start: ' + logs)
  await runPublicSmoke(origin)
  async function visit() {
    const response = await fetch(origin + '/')
    const cookie = response.headers.getSetCookie().find(value => value.startsWith('__Host-casasmart-guest='))?.split(';')[0]
    const body = await response.text()
    assert.equal(response.status, 200, logs)
    assert.ok(cookie, 'missing guest cookie: ' + logs)
    return { cookie, body }
  }
  const a = await visit(), b = await visit()
  assert.notEqual(a.cookie, b.cookie)
  assert.match(a.body, /Personalizare/)
  const homes = (await db.query('SELECT id, "userId" FROM household ORDER BY "createdAt", id')).rows
  assert.equal(homes.length, 2)
  const item = randomUUID()
  await db.query(`INSERT INTO inventory_item (id, "householdId", "userId", name, category, quantity, unit, minimum, photo)
    VALUES ($1,$2,$3,'Private test item','Alimente',1,'buc',1,'data:image/jpeg;base64,/9j/2Q==')`, [item, homes[0].id, homes[0].userId])
  // Identify the first browser's household from its signed token's UUID.
  const firstId = a.cookie.split('=')[1].split('.')[0]
  await db.query('UPDATE inventory_item SET "householdId"=$1, "userId"=$2 WHERE id=$3', [firstId, 'guest:' + firstId, item])
  const own = await fetch(origin + '/', { headers: { cookie: a.cookie } })
  const other = await fetch(origin + '/', { headers: { cookie: b.cookie } })
  assert.match(await own.text(), /Private test item/)
  assert.doesNotMatch(await other.text(), /Private test item/)
  assert.equal((await fetch(origin + '/api/inventory/' + item + '/photo', { headers: { cookie: a.cookie } })).status, 200)
  assert.equal((await fetch(origin + '/api/inventory/' + item + '/photo', { headers: { cookie: b.cookie } })).status, 404)
  assert.equal((await fetch(origin + '/utilities', { headers: { cookie: a.cookie }, redirect: 'manual' })).status, 307)
  for (const route of ['/auto', '/account']) {
    const response = await fetch(origin + route, { headers: { cookie: a.cookie }, redirect: 'manual' })
    assert.equal(response.status, 307, route + ' must require an account: ' + logs + '\n' + await response.text())
    assert.match(response.headers.get('location') ?? '', /sign-in/)
  }
  const signup = await fetch(origin + '/api/auth/sign-up/email', {
    method: 'POST', headers: { 'content-type': 'application/json', origin },
    body: JSON.stringify({ name: 'Test User', email: 'guest-test@example.com', password: 'Local-test-password-123' }),
  })
  assert.equal(signup.status, 200, await signup.text())
  const authCookies = signup.headers.getSetCookie().map(value => value.split(';')[0]).join('; ')
  assert.ok(authCookies)
  for (const route of ['/auto', '/account', '/utilities']) {
    const response = await fetch(origin + route, { headers: { cookie: authCookies }, redirect: 'manual' })
    assert.equal(response.status, 200, route + ' should load for an authenticated account: ' + logs)
  }
  const manifest = JSON.parse(await readFile(new URL('../.next/server/server-reference-manifest.json', import.meta.url), 'utf8'))
  async function invokeAction(name, args, cookie = authCookies) {
    const actionId = Object.entries(manifest.node).find(([, value]) => value.exportedName === name)?.[0]
    assert.ok(actionId, `build must include the ${name} action`)
    try {
      return await fetch(origin + '/', {
        method: 'POST', headers: { 'next-action': actionId, 'content-type': 'text/plain;charset=UTF-8',
          accept: 'text/x-component', origin, cookie }, body: JSON.stringify(args),
      })
    } catch (error) {
      throw new Error(`The ${name} server action disconnected: ${error instanceof Error ? error.message : String(error)}\n${logs}`)
    }
  }
  const budgetSave = await invokeAction('saveFinance', [{ kind: 'cap', amount: '400', day: '2026-12-01', category: '', note: '' }], a.cookie)
  assert.equal(budgetSave.status, 200, 'a guest can save a private family budget')
  const secondId = b.cookie.split('=')[1].split('.')[0]
  assert.equal((await db.query('SELECT id FROM family_finance WHERE home=$1 AND kind=$2', [firstId, 'cap'])).rows.length, 1)
  const guestRead = await invokeAction('getFinance', ['2026'], b.cookie)
  assert.equal(guestRead.status, 200, 'a second guest can read their own empty budget')
  assert.equal((await db.query('SELECT id FROM family_finance WHERE home=$1', [secondId])).rows.length, 0)
  const importAvailable = await invokeAction('getGuestImportAvailable', [], authCookies + '; ' + a.cookie)
  assert.equal(importAvailable.status, 200, 'an account can see guest data ready to import')
  const importAction = Object.entries(manifest.node).find(([, value]) => value.exportedName === 'importGuestHousehold')?.[0]
  assert.ok(importAction, 'build must include the import action')
  const imported = await fetch(origin + '/', {
    method: 'POST', headers: { 'next-action': importAction, 'content-type': 'text/plain;charset=UTF-8',
      accept: 'text/x-component', origin, cookie: a.cookie + '; ' + authCookies }, body: '[]',
  })
  assert.equal(imported.status, 200, await imported.text())
  const [moved] = (await db.query('SELECT "householdId", "userId" FROM inventory_item WHERE id=$1', [item])).rows
  assert.notEqual(moved.householdId, firstId)
  const [account] = (await db.query('SELECT id FROM "user" WHERE email=$1', ['guest-test@example.com'])).rows
  assert.equal(moved.userId, account.id)
  const [targetHome] = (await db.query('SELECT "householdId" FROM household_member WHERE "userId"=$1 LIMIT 1', [account.id])).rows
  assert.equal((await db.query('SELECT id FROM family_finance WHERE home=$1 AND kind=$2', [targetHome.householdId, 'cap'])).rows.length, 1,
    'guest budget moves into the authenticated household')
  assert.equal((await db.query('SELECT id FROM family_finance WHERE home=$1', [firstId])).rows.length, 0,
    'guest finance data is removed after import')
  if (process.env.CASASMART_TEST_PDF_BROWSER === 'true') await testUtilityPdf(origin, authCookies)
  if (process.env.CASASMART_TEST_BARCODE_BROWSER === 'true') await testBarcodeCamera(origin, authCookies)
  const searchAction = Object.entries(manifest.node).find(([, value]) => value.exportedName === 'searchProductsByName')?.[0]
  assert.ok(searchAction, 'build must include the product search action')
  const search = await fetch(origin + '/', {
    method: 'POST', headers: { 'next-action': searchAction, 'content-type': 'text/plain;charset=UTF-8',
      accept: 'text/x-component', origin, cookie: authCookies }, body: JSON.stringify(['Herzens Sache Salam clasic']),
  })
  assert.equal(search.status, 200)
  assert.match(await search.text(), /4006229030008/)
  const [categoryProduct] = (await db.query('SELECT categories FROM product_catalog WHERE barcode=$1', ['4006229030008'])).rows
  assert.match(categoryProduct.categories, /salam/)

  const accentSave = await invokeAction('setUserAccent', ['ocean'])
  assert.equal(accentSave.status, 200, 'user accent can be changed')
  const categoryAdd = await invokeAction('addHouseholdCategory', ['Grădină'])
  assert.equal(categoryAdd.status, 200, 'household category can be added')
  const [customization] = (await db.query('SELECT "accentId" FROM user_customization WHERE "userId"=$1', [account.id])).rows
  assert.ok(customization, 'customization row belongs to the account household: ' + JSON.stringify((await db.query('SELECT "householdId", "accentId", "customCategories" FROM household_customization')).rows))
  assert.equal(customization.accentId, 'ocean')
  const [householdCategory] = (await db.query('SELECT "customCategories" FROM household_customization hc JOIN household_member hm ON hm."householdId"=hc."householdId" WHERE hm."userId"=$1', [account.id])).rows
  assert.deepEqual(householdCategory.customCategories, ['Grădină'])
  const customInventory = await invokeAction('addInventoryItem', [{ name: 'Pământ pentru flori', category: 'Grădină', quantity: 2, minimum: 1, unit: 'saci' }])
  const customInventoryBody = await customInventory.text()
  assert.equal(customInventory.status, 200, `custom category is accepted for an inventory item: ${customInventoryBody}\n${logs}`)
  const categoryDelete = await invokeAction('removeHouseholdCategory', ['Grădină'])
  assert.equal(categoryDelete.status, 200, 'custom category can be removed')
  const [reassigned] = (await db.query('SELECT category FROM inventory_item WHERE name=$1 AND "householdId"=(SELECT id FROM household WHERE "userId"=$2)', ['Pământ pentru flori', account.id])).rows
  assert.equal(reassigned.category, 'Altele', 'products from a deleted category remain in the inventory')
  const dashboardAction = await invokeAction('getDashboardData', [])
  const dashboardText = await dashboardAction.text()
  assert.equal(dashboardAction.status, 200, `dashboard failed: ${dashboardText}\n${logs}`)
  assert.match(dashboardText, /"accentId":"ocean"/)
  const isolatedDashboard = await invokeAction('getDashboardData', [], b.cookie)
  const isolatedBody = await isolatedDashboard.text()
  assert.equal(isolatedDashboard.status, 200, `isolated dashboard failed: ${isolatedBody}\n${logs}`)
  assert.match(isolatedBody, /"accentId":"forest"/)
  assert.doesNotMatch(isolatedBody, /Grădină|Pământ pentru flori/)
  const addBill = await invokeAction('addUtilityBill', [{ provider: 'Local payment demo', serviceType: 'electricity',
    amount: 123.45, dueDate: '2026-12-31', billingPeriod: '2026-12' }])
  assert.equal(addBill.status, 200, 'authenticated test account can add a utility bill')
  const [demoBill] = (await db.query('SELECT id, paid FROM utility_bill WHERE provider=$1', ['Local payment demo'])).rows
  assert.ok(demoBill)
  assert.equal(demoBill.paid, false)
  const quote = await invokeAction('getUtilityPaymentQuote', [demoBill.id])
  assert.equal(quote.status, 200)
  assert.match(await quote.text(), /casasmart-local-demo-v1/)
  const simulated = await invokeAction('startUtilityPayment', [demoBill.id, 'casasmart-local-demo-v1'])
  assert.equal(simulated.status, 200)
  assert.match(await simulated.text(), /simulated/)
  const [payment] = (await db.query('SELECT "providerKey", status FROM utility_payment WHERE "billId"=$1', [demoBill.id])).rows
  assert.equal(payment.providerKey, 'casasmart-local-demo')
  assert.equal(payment.status, 'succeeded')
  const [unpaidDemoBill] = (await db.query('SELECT paid FROM utility_bill WHERE id=$1', [demoBill.id])).rows
  assert.equal(unpaidDemoBill.paid, false, 'local payment demo must not mark the invoice paid')
  const duplicate = await invokeAction('startUtilityPayment', [demoBill.id, 'casasmart-local-demo-v1'])
  assert.equal(duplicate.status, 200)
  assert.match(await duplicate.text(), /Factura are deja o plată simulată sau în verificare/, 'a successful local simulation must not be replayed')
  assert.equal((await db.query('SELECT count(*)::int AS count FROM utility_payment WHERE "billId"=$1', [demoBill.id])).rows[0].count, 1)
  console.log('Guest isolation passed with Next.js and in-memory PostgreSQL.')
} finally {
  if (child && child.exitCode === null) {
    child.kill()
    await new Promise(resolve => child.once('exit', resolve))
  }
  await socket.stop()
  await db.close()
}
