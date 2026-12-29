import test from 'node:test'
import assert from 'node:assert/strict'
import { createSmartPayClient, classifySmartPayStatus, parseSmartPayResponse } from './smartpay.mjs'

const env = {
  SMARTPAY_CLIENT_ID: 'test-client',
  SMARTPAY_CERT_BASE64: Buffer.from('-----BEGIN CERTIFICATE-----\ntest').toString('base64'),
  SMARTPAY_KEY_BASE64: Buffer.from('-----BEGIN PRIVATE KEY-----\ntest').toString('base64'),
  SMARTPAY_RETURN_URL: 'https://example.com/utilities',
}

test('preserves large payment IDs without rounding', async () => {
  const response = parseSmartPayResponse('{"status":200,"result":{"paymentId":9007199254740993,"access_token":"a","refresh_token":"b"}}')
  const client = createSmartPayClient(env, async () => response)
  assert.equal((await client.authenticate()).paymentId, '9007199254740993')
  const unsafe = createSmartPayClient(env, async () => ({ status: 200, result: { paymentId: 9007199254740992, access_token: 'a', refresh_token: 'b' } }))
  await assert.rejects(() => unsafe.authenticate(), /payment ID/)
})
test('production requires explicit activation', () => {
  assert.throws(() => createSmartPayClient({ ...env, SMARTPAY_ENV: 'production' }), /disabled/)
})
test('only final settlement is successful', () => {
  assert.equal(classifySmartPayStatus('ACSC'), 'succeeded')
  assert.equal(classifySmartPayStatus('ACCC'), 'succeeded')
  for (const status of ['INIT', 'RCVD', 'ACTC', 'ACCP', 'ACSP', 'PDNG', 'PATC']) assert.equal(classifySmartPayStatus(status), 'processing')
  assert.throws(() => classifySmartPayStatus('UNKNOWN'))
})
test('authentication, initiation and status use the same payment token', async () => {
  const calls = []
  const client = createSmartPayClient(env, async (request) => {
    calls.push(request)
    if (request.path.includes('/token?')) return { status: 200, result: { paymentId: 123, access_token: 'secret', refresh_token: 'refresh' } }
    if (request.path.includes('/initPayment/')) return { status: 200, redirectUri: 'https://sandbox.pay.smartfintech.eu/payment-initiation?x=1' }
    return { status: 200, payload: 'ACSP' }
  })
  const session = await client.authenticate()
  assert.deepEqual(session, { paymentId: '123', token: 'secret', refreshToken: 'refresh' })
  const checkout = await client.initiate(session, {
    creditorName: 'Test supplier', creditorIban: 'RO49AAAA1B31007593840000',
    amountInBani: 12345, currency: 'RON', details: 'Invoice test', customerId: 'test-user',
  })
  assert.match(checkout.redirectUrl, /^https:\/\/sandbox\.pay\.smartfintech\.eu\//)
  assert.equal(calls[1].headers.Authorisation, 'Bearer secret')
  assert.equal(calls[1].body.amount, 123.45)
  assert.deepEqual(await client.status(session), { transactionStatus: 'ACSP', state: 'processing' })
  assert.equal(calls[2].headers.Authorisation, 'Bearer secret')
})
test('untrusted checkout redirect is rejected', async () => {
  const client = createSmartPayClient(env, async () => ({ status: 200, redirectUri: 'https://evil.example/checkout' }))
  await assert.rejects(client.initiate({ paymentId: '123', token: 'secret' }, {
    creditorName: 'Test', creditorIban: 'RO49AAAA1B31007593840000', amountInBani: 100,
    currency: 'RON', details: 'test', customerId: 'user',
  }), /checkout URL/)
})

test('additional signature links are restricted to the configured SmartPay host', async () => {
  const session = { paymentId: '123', token: 'secret', refreshToken: 'refresh' }
  for (const [url, expected] of [
    ['https://sandbox.pay.smartfintech.eu/sign?token=test', 'https://sandbox.pay.smartfintech.eu/sign?token=test'],
    ['https://sandbox.pay.smartfintech.eu.evil.example/sign', undefined],
    ['https://user@sandbox.pay.smartfintech.eu/sign', undefined],
    ['http://sandbox.pay.smartfintech.eu/sign', undefined],
    ['javascript:alert(1)', undefined],
  ]) {
    const client = createSmartPayClient(env, async () => ({ status: 200, payload: { transactionStatus: 'PATC', signatureUrl: url } }))
    const result = await client.status(session)
    assert.equal(result.state, 'processing')
    assert.equal(result.requiresSignature, true)
    assert.equal(result.signatureUrl, expected)
  }
  const client = createSmartPayClient(env, async () => ({ status: 200, payload: { transactionStatus: 'ACSP', signatureUrl: 'https://sandbox.pay.smartfintech.eu/sign' } }))
  assert.equal((await client.status(session)).signatureUrl, undefined)
})

test('refresh stays bound to the original payment', async () => {
  const client = createSmartPayClient(env, async (request) => {
    assert.equal(request.headers.access_token, 'old')
    assert.deepEqual(request.form, { client_id: 'test-client', refresh_token: 'refresh' })
    assert.ok(!request.path.includes('refresh_token'))
    return { status: 200, result: { paymentId: 123, access_token: 'new', refresh_token: 'next' } }
  })
  assert.deepEqual(await client.refresh({ paymentId: '123', token: 'old', refreshToken: 'refresh' }), { paymentId: '123', token: 'new', refreshToken: 'next' })
})

import { sealPaymentTokens, openPaymentTokens } from './payment-secrets.mjs'
test('payment tokens are authenticated and bound to the household and bill', () => {
  const env = { UTILITY_PAYMENT_TOKEN_KEY: Buffer.alloc(32, 7).toString('base64') }
  const scope = { householdId: 'home', billId: 'bill', paymentId: 'payment' }
  const tokens = { token: 'access', refreshToken: 'refresh' }
  const sealed = sealPaymentTokens(tokens, scope, env)
  assert.ok(!sealed.includes('access'))
  assert.deepEqual(openPaymentTokens(sealed, scope, env), tokens)
  assert.throws(() => openPaymentTokens(sealed, { ...scope, householdId: 'other' }, env))
  assert.throws(() => openPaymentTokens(sealed + '.extra', scope, env))
  assert.throws(() => sealPaymentTokens(tokens, scope, {}))
})
