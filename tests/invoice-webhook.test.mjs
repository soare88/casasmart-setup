import test from 'node:test'
import assert from 'node:assert/strict'
import { createHmac } from 'node:crypto'
import { verifyInvoiceWebhook, invoiceRecipientTokens } from '../lib/invoice-webhook.mjs'

test('webhook validates signature, body and timestamp', () => {
  const key = Buffer.alloc(32, 7)
  const secret = 'whsec_' + key.toString('base64')
  const now = 1800000000000
  const timestamp = String(now / 1000)
  const id = 'msg_test'
  const body = '{"type":"email.received"}'
  const signature = 'v1,' + createHmac('sha256', key).update(id + '.' + timestamp + '.' + body).digest('base64')
  const headers = { id, timestamp, signature }
  assert.equal(verifyInvoiceWebhook(body, headers, secret, now), true)
  assert.equal(verifyInvoiceWebhook(body + ' ', headers, secret, now), false)
  assert.equal(verifyInvoiceWebhook(body, headers, secret, now + 301000), false)
  assert.equal(verifyInvoiceWebhook(body, { ...headers, signature: 'v1,AA==' }, secret, now), false)
})

test('only exact configured recipient domain and token format are accepted', () => {
  const token = 'ab'.repeat(32)
  assert.deepEqual(invoiceRecipientTokens(['bills-' + token + '@in.example.com',
    'bills-' + token + '@evil.example', 'bills-' + token + '@in.example.com.evil'], 'in.example.com'), [token])
})
