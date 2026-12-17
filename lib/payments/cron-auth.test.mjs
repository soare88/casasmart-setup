import test from 'node:test'
import assert from 'node:assert/strict'
import { isAuthorizedCron } from './cron-auth.mjs'

const secret = 'a'.repeat(32)
test('cron requires a configured strong secret and exact bearer header', () => {
  assert.equal(isAuthorizedCron('Bearer ' + secret, secret), true)
  for (const header of [null, '', secret, 'Bearer wrong', 'bearer ' + secret, 'Bearer ' + secret + ' ']) {
    assert.equal(isAuthorizedCron(header, secret), false)
  }
  assert.equal(isAuthorizedCron('Bearer undefined', undefined), false)
  assert.equal(isAuthorizedCron('Bearer short', 'short'), false)
})
