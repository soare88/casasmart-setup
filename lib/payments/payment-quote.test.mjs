import assert from 'node:assert/strict'
import test from 'node:test'
import { randomBytes } from 'node:crypto'
import { createPaymentQuote, verifyPaymentQuote } from './payment-quote.mjs'

test('confirmarea expiră și este legată de toate datele plății', () => {
  const env = { UTILITY_PAYMENT_TOKEN_KEY: randomBytes(32).toString('base64') }
  const now = 1800000000000
  const details = ['house', 'user', 'bill', 'provider', '123.45', 'RON', 'encrypted', 'name', 'iban']
  const token = createPaymentQuote(details, now, env)
  assert.equal(verifyPaymentQuote(token, details, now, env), true)
  for (let i = 0; i < details.length; i++) {
    const changed = [...details]; changed[i] += '-changed'
    assert.equal(verifyPaymentQuote(token, changed, now, env), false)
  }
  assert.equal(verifyPaymentQuote(token, details, now + 300000, env), false)
  assert.equal(verifyPaymentQuote(token + 'x', details, now, env), false)
  assert.equal(verifyPaymentQuote(token, details, now, {}), false)
})
