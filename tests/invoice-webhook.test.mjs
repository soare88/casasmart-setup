import test from 'node:test'
import assert from 'node:assert/strict'
import { createHmac } from 'node:crypto'
import { verifyInvoiceWebhook, invoiceRecipientTokens, unprocessedInvoiceConnections } from '../lib/invoice-webhook.mjs'
import { isInvoiceInboxConfigured } from '../lib/utility-operators.ts'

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

test('retries process only operator connections without a stored draft', () => {
  const connections = [{ id: 'a', token: 'token-a' }, { id: 'b', token: 'token-b' }]
  assert.deepEqual(unprocessedInvoiceConnections(connections, ['a']), [connections[1]])
  assert.deepEqual(unprocessedInvoiceConnections(connections, ['a', 'b']), [])
})

test('inbox configuration requires a domain, provider key and signing-secret shape', () => {
  const saved = { domain: process.env.INVOICE_INBOUND_DOMAIN, key: process.env.RESEND_INBOUND_API_KEY, sendKey: process.env.RESEND_API_KEY, secret: process.env.INVOICE_INBOUND_WEBHOOK_SECRET }
  try {
    process.env.INVOICE_INBOUND_DOMAIN = 'in.example.com'
    process.env.RESEND_API_KEY = 're_test'
    delete process.env.RESEND_INBOUND_API_KEY
    process.env.INVOICE_INBOUND_WEBHOOK_SECRET = 'whsec_' + Buffer.alloc(32).toString('base64')
    assert.equal(isInvoiceInboxConfigured(), false, 'sending credentials do not configure invoice intake')
    process.env.RESEND_INBOUND_API_KEY = 're_inbound_test'
    assert.equal(isInvoiceInboxConfigured(), true)
    process.env.INVOICE_INBOUND_WEBHOOK_SECRET = 'not-a-secret'
    assert.equal(isInvoiceInboxConfigured(), false)
    process.env.INVOICE_INBOUND_DOMAIN = 'invalid_domain'
    process.env.INVOICE_INBOUND_WEBHOOK_SECRET = 'whsec_' + Buffer.alloc(32).toString('base64')
    process.env.RESEND_INBOUND_API_KEY = 're_inbound_test'
    assert.equal(isInvoiceInboxConfigured(), false)
  } finally {
    for (const [name, value] of [['INVOICE_INBOUND_DOMAIN', saved.domain], ['RESEND_INBOUND_API_KEY', saved.key],
      ['RESEND_API_KEY', saved.sendKey],
      ['INVOICE_INBOUND_WEBHOOK_SECRET', saved.secret]]) {
      if (value === undefined) delete process.env[name]
      else process.env[name] = value
    }
  }
})
