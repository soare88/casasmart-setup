import assert from 'node:assert/strict'
import { test } from 'node:test'
import { encryptUtilityBillReference, decryptUtilityBillReference, isUtilityBillReferenceConfigured } from '../lib/utility-bill-reference.ts'

test('referințele sunt criptate și legate de gospodărie și factură', () => {
  const previous = process.env.UTILITY_BILL_REFERENCE_KEY
  process.env.UTILITY_BILL_REFERENCE_KEY = Buffer.alloc(32, 7).toString('base64')
  try {
    assert.equal(isUtilityBillReferenceConfigured(), true)
    const sealed = encryptUtilityBillReference('INV-123456', 'home-a', 'bill-a')
    assert.ok(sealed)
    assert.ok(!sealed.includes('INV-123456'))
    assert.equal(decryptUtilityBillReference(sealed, 'home-a', 'bill-a'), 'INV-123456')
    assert.throws(() => decryptUtilityBillReference(sealed, 'home-b', 'bill-a'))
    assert.throws(() => decryptUtilityBillReference(sealed, 'home-a', 'bill-b'))
    assert.throws(() => decryptUtilityBillReference(sealed + '.extra', 'home-a', 'bill-a'))
    assert.throws(() => encryptUtilityBillReference('bad\nreference', 'home-a', 'bill-a'))
    delete process.env.UTILITY_BILL_REFERENCE_KEY
    assert.equal(isUtilityBillReferenceConfigured(), false)
    assert.throws(() => encryptUtilityBillReference('INV-1', 'home-a', 'bill-a'))
    assert.equal(encryptUtilityBillReference('', 'home-a', 'bill-a'), null)
  } finally {
    if (previous === undefined) delete process.env.UTILITY_BILL_REFERENCE_KEY
    else process.env.UTILITY_BILL_REFERENCE_KEY = previous
  }
})
