import assert from 'node:assert/strict'
import https from 'node:https'
import { EventEmitter } from 'node:events'
import { randomBytes, randomUUID } from 'node:crypto'
import { eq } from 'drizzle-orm'

if (process.env.CASASMART_PAYMENT_TEST !== '1' || new URL(process.env.DATABASE_URL || 'invalid:').hostname !== '127.0.0.1') {
  throw new Error('Run this worker only through the isolated payment test runner.')
}
Object.assign(process.env, {
  NODE_ENV: 'test', VERCEL_ENV: 'preview', SMARTPAY_ENV: 'sandbox', SMARTPAY_ENABLE_LIVE: 'false',
  SMARTPAY_CHECKOUT_ENABLED: 'true', SMARTPAY_CLIENT_ID: 'test',
  SMARTPAY_CERT_BASE64: Buffer.from('-----BEGIN CERTIFICATE-----\ntest').toString('base64'),
  SMARTPAY_KEY_BASE64: Buffer.from('-----BEGIN PRIVATE KEY-----\ntest').toString('base64'),
  SMARTPAY_RETURN_URL: 'https://example.com/utilities',
  UTILITY_PAYMENT_TOKEN_KEY: randomBytes(32).toString('base64'),
  UTILITY_BILL_REFERENCE_KEY: randomBytes(32).toString('base64'),
  SMARTPAY_VERIFIED_PAYEES: JSON.stringify([{ provider: 'Test supplier', creditorName: 'Test supplier', creditorIban: 'RO49AAAA1B31007593840000' }]),
})
let nextId = 100
let status = 'ACSP'
let calls = 0
let failInitiation = false
let expireNextStatus = false
const originalRequest = https.request
const originalFetch = globalThis.fetch
globalThis.fetch = async () => { throw new Error('Network disabled in payment tests') }
https.request = (options, callback) => {
  if (!['mtls.sandbox.pay.smartfintech.eu', 'mtls.pay.smartfintech.eu'].includes(options.hostname)) throw new Error('Unexpected host')
  calls++
  const request = new EventEmitter()
  request.setTimeout = () => request
  let requestBody = ''
  request.write = (chunk) => { requestBody += String(chunk); return true }
  request.destroy = () => request
  request.end = () => {
    let payload
    if (options.path.includes('/token?')) {
      const id = ++nextId
      payload = { status: 200, result: { paymentId: id, access_token: 'access-' + id, refresh_token: 'refresh-' + id } }
    } else if (options.path.includes('/initPayment/')) {
      if (failInitiation) {
        queueMicrotask(() => request.emit('error', new Error('Simulated connection loss')))
        return
      }
      payload = { status: 200, redirectUri: 'https://' + (process.env.SMARTPAY_ENV === 'production' ? 'pay' : 'sandbox.pay') + '.smartfintech.eu/payment-initiation' }
    } else if (options.path.includes('/status/')) {
      assert.match(options.headers.Authorisation, /^Bearer access-/)
      if (expireNextStatus) { expireNextStatus = false; payload = { status: 401 } }
      else payload = { status: 200, payload: status }
    } else if (options.path.includes('/refreshToken')) {
      assert.match(options.headers['Content-Type'], /^multipart\/form-data; boundary=/)
      assert.match(requestBody, /name="client_id"\r\n\r\ntest/)
      assert.match(requestBody, /name="refresh_token"\r\n\r\nrefresh-/)
      const id = Number(String(options.headers.access_token).split('-')[1])
      payload = { status: 200, result: { paymentId: id, access_token: 'access-' + id, refresh_token: 'refresh-' + id } }
    } else throw new Error('Unexpected mocked request')
    const response = new EventEmitter()
    response.statusCode = 200
    response.destroy = () => {}
    queueMicrotask(() => {
      callback(response)
      response.emit('data', Buffer.from(JSON.stringify(payload)))
      response.emit('end')
    })
  }
  return request
}
const load = async (path) => {
  const mod = await import(new URL(path, import.meta.url).href)
  return mod.default ?? mod
}
let pool
try {
  const database = await load('../lib/db/index.ts')
  const { db } = database
  pool = database.pool
  const { utilityBills, utilityPayments } = await load('../lib/db/schema.ts')
  const { ensureUtilityPaymentsTable } = await load('../lib/db/ensure-utility-payments.ts')
  const { encryptUtilityBillReference } = await load('../lib/utility-bill-reference.ts')
  const { beginSmartPay: initiateSmartPay, getSmartPayQuote, checkSmartPay, reconcileSmartPayBatch } = await load('../lib/payments/utility-payment-service.ts')
  const beginSmartPay = async (householdId, billId, userId) => {
    const quote = await getSmartPayQuote(householdId, billId, userId)
    return initiateSmartPay(householdId, billId, userId, quote.token)
  }
  await ensureUtilityPaymentsTable()
  const household = randomUUID()
  async function bill(reference = randomUUID()) {
    const id = randomUUID()
    await db.insert(utilityBills).values({
      id, householdId: household, userId: 'test-user', provider: 'Test supplier', serviceType: 'electricity',
      amount: '123.45', currency: 'RON', dueDate: '2026-12-30', billingPeriod: '2026-12',
      referenceEncrypted: encryptUtilityBillReference(reference, household, id),
    })
    return id
  }
  const sandboxBill = await bill()
  const quote = await getSmartPayQuote(household, sandboxBill, 'test-user')
  assert.equal(quote.creditorName, 'Test supplier')
  await assert.rejects(() => initiateSmartPay(household, sandboxBill, 'other-user', quote.token))
  await assert.rejects(() => initiateSmartPay(household, sandboxBill, 'test-user', 'invalid'))
  await db.update(utilityBills).set({ amount: '124.45' }).where(eq(utilityBills.id, sandboxBill))
  await assert.rejects(() => initiateSmartPay(household, sandboxBill, 'test-user', quote.token))
  await db.update(utilityBills).set({ amount: '123.45' }).where(eq(utilityBills.id, sandboxBill))
  assert.match((await beginSmartPay(household, sandboxBill, 'test-user')).redirectUrl, /sandbox\.pay/)
  await assert.rejects(() => beginSmartPay(household, sandboxBill, 'test-user'))
  await assert.rejects(() => checkSmartPay('other-household', sandboxBill))
  expireNextStatus = true
  assert.equal((await checkSmartPay(household, sandboxBill)).state, 'processing')
  status = 'ACSC'
  assert.equal((await checkSmartPay(household, sandboxBill)).state, 'succeeded')
  const [sandboxRow] = await db.select().from(utilityBills).where(eq(utilityBills.id, sandboxBill))
  assert.equal(sandboxRow.paid, false)
  const duplicateA = await bill('DUPLICATE-TEST')
  const duplicateB = await bill('DUPLICATE-TEST')
  await beginSmartPay(household, duplicateA, 'test-user')
  await assert.rejects(() => beginSmartPay(household, duplicateB, 'test-user'), /referință/)
  assert.equal((await checkSmartPay(household, duplicateA)).state, 'succeeded')
  await assert.rejects(() => beginSmartPay(household, duplicateB, 'test-user'), /referință/)

  const orphanBill = await bill()
  const orphan = randomUUID()
  await db.insert(utilityPayments).values({
    id: orphan, householdId: household, billId: orphanBill, providerKey: 'smartpay-sandbox',
    status: 'pending', amount: '123.45', currency: 'RON', idempotencyKey: randomUUID(),
    createdAt: new Date(Date.now() - 20 * 60_000),
  })
  assert.equal((await reconcileSmartPayBatch()).expiredReservations, 1)
  const [orphanRow] = await db.select().from(utilityPayments).where(eq(utilityPayments.id, orphan))
  assert.equal(orphanRow.status, 'failed')

  const uncertainBill = await bill()
  await beginSmartPay(household, uncertainBill, 'test-user')
  status = 'UNKNOWN'
  await assert.rejects(() => checkSmartPay(household, uncertainBill))
  await assert.rejects(() => beginSmartPay(household, uncertainBill, 'test-user'))
  status = 'ACSC'
  await db.update(utilityPayments).set({ updatedAt: new Date(Date.now() - 120_000) }).where(eq(utilityPayments.billId, uncertainBill))
  assert.equal((await reconcileSmartPayBatch()).succeeded, 1)

  const signatureBill = await bill()
  await beginSmartPay(household, signatureBill, 'test-user')
  status = { transactionStatus: 'PATC', signatureUrl: 'https://sandbox.pay.smartfintech.eu/sign?token=test' }
  const signature = await checkSmartPay(household, signatureBill)
  assert.equal(signature.state, 'processing')
  assert.equal(signature.requiresSignature, true)
  assert.equal(signature.signatureUrl, status.signatureUrl)
  await assert.rejects(() => beginSmartPay(household, signatureBill, 'test-user'))
  status = 'ACSC'
  assert.equal((await checkSmartPay(household, signatureBill)).state, 'succeeded')

  const interruptedBill = await bill()
  failInitiation = true
  await assert.rejects(() => beginSmartPay(household, interruptedBill, 'test-user'))
  failInitiation = false
  await assert.rejects(() => beginSmartPay(household, interruptedBill, 'test-user'))
  const [interrupted] = await db.select().from(utilityPayments).where(eq(utilityPayments.billId, interruptedBill))
  assert.equal(interrupted.status, 'pending')
  assert.ok(interrupted.providerSecretEncrypted)
  assert.equal((await checkSmartPay(household, interruptedBill)).state, 'succeeded')

  process.env.SMARTPAY_ENV = 'production'
  process.env.VERCEL_ENV = 'production'
  process.env.SMARTPAY_ENABLE_LIVE = 'true'
  const liveBill = await bill()
  await beginSmartPay(household, liveBill, 'test-user')
  assert.equal((await checkSmartPay(household, liveBill)).state, 'succeeded')
  const [liveRow] = await db.select().from(utilityBills).where(eq(utilityBills.id, liveBill))
  assert.equal(liveRow.paid, true)
  assert.ok(calls > 0)
  console.log('Utility payment integration passed with PostgreSQL WASM and mocked SmartPay.')
} finally {
  https.request = originalRequest
  globalThis.fetch = originalFetch
  await pool?.end()
}
