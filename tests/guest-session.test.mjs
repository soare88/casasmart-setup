import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createGuestSession, guestLifetimeSeconds, isGuestUserId, readGuestSession } from '../lib/guest-session.mjs'

test('sesiunile de vizitator sunt distincte, semnate și expiră', () => {
  const secret = 'a'.repeat(32), now = 1800000000000
  const a = createGuestSession(secret, now), b = createGuestSession(secret, now)
  const id = readGuestSession(a, secret, now)
  assert.ok(id)
  assert.notEqual(id, readGuestSession(b, secret, now))
  assert.equal(isGuestUserId('guest:' + id), true)
  assert.equal(readGuestSession(a, 'b'.repeat(32), now), null)
  assert.equal(readGuestSession(a.slice(0, -1) + (a.endsWith('A') ? 'B' : 'A'), secret, now), null)
  assert.equal(readGuestSession(a, secret, now + guestLifetimeSeconds * 1000), null)
  assert.equal(readGuestSession(a, undefined, now), null)
  assert.throws(() => createGuestSession('short', now))
})
