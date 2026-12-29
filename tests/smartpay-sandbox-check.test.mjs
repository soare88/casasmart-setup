import assert from 'node:assert/strict'
import { test } from 'node:test'
import { checkSmartPaySandbox } from '../scripts/check-smartpay-sandbox.mjs'

test('sandbox checker refuses production and missing credentials before network access', async () => {
  await assert.rejects(() => checkSmartPaySandbox({}, true), /exclusiv în sandbox/)
  await assert.rejects(() => checkSmartPaySandbox({ SMARTPAY_ENV: 'sandbox', SMARTPAY_ENABLE_LIVE: 'true' }, true), /exclusiv în sandbox/)
  await assert.rejects(() => checkSmartPaySandbox({ SMARTPAY_ENV: 'sandbox', VERCEL_ENV: 'production' }, true), /exclusiv în sandbox/)
  await assert.rejects(() => checkSmartPaySandbox({ SMARTPAY_ENV: 'sandbox' }, true), /SMARTPAY_CLIENT_ID/)
})

test('sandbox checker rejects invalid certificates without disclosing values', async () => {
  await assert.rejects(() => checkSmartPaySandbox({
    SMARTPAY_ENV: 'sandbox', SMARTPAY_CLIENT_ID: 'private-test-id',
    SMARTPAY_CERT_BASE64: 'invalid-cert', SMARTPAY_KEY_BASE64: 'invalid-key',
    SMARTPAY_RETURN_URL: 'https://example.com/utilities',
  }, true), error => /valide/.test(error.message) && !error.message.includes('private-test-id'))
})
