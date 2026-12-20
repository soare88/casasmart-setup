import assert from 'node:assert/strict'
import { test } from 'node:test'
import { validRomanianIban } from '../lib/romanian-iban.mjs'

test('verifică formatul și suma de control a unui IBAN românesc', () => {
  assert.equal(validRomanianIban('RO49 AAAA 1B31 0075 9384 0000'), true)
  assert.equal(validRomanianIban('RO48AAAA1B31007593840000'), false)
  assert.equal(validRomanianIban('DE89370400440532013000'), false)
  assert.equal(validRomanianIban(null), false)
})
