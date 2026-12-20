import { createHmac, randomUUID, timingSafeEqual } from 'node:crypto'

export const guestLifetimeSeconds = 180 * 24 * 60 * 60
export const guestCookieName = process.env.NODE_ENV === 'production' ? '__Host-casasmart-guest' : 'casasmart-guest'
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/

function sign(payload, secret) {
  if (typeof secret !== 'string' || Buffer.byteLength(secret) < 32) throw new Error('Guest session secret unavailable')
  return createHmac('sha256', secret).update('casasmart-guest-v1:' + payload).digest('base64url')
}

export function createGuestSession(secret, now = Date.now()) {
  const payload = randomUUID() + '.' + (Math.floor(now / 1000) + guestLifetimeSeconds)
  return payload + '.' + sign(payload, secret)
}

export function readGuestSession(token, secret, now = Date.now()) {
  if (typeof token !== 'string' || token.length > 120) return null
  const parts = token.split('.')
  if (parts.length !== 3 || !uuid.test(parts[0]) || !/^\d{10}$/.test(parts[1]) || !/^[A-Za-z0-9_-]{43}$/.test(parts[2])) return null
  const expires = Number(parts[1]), seconds = Math.floor(now / 1000)
  if (expires <= seconds || expires > seconds + guestLifetimeSeconds) return null
  try {
    const expected = Buffer.from(sign(parts[0] + '.' + parts[1], secret))
    const actual = Buffer.from(parts[2])
    return expected.length === actual.length && timingSafeEqual(expected, actual) ? parts[0] : null
  } catch { return null }
}

export function isGuestUserId(value) {
  return typeof value === 'string' && value.startsWith('guest:') && uuid.test(value.slice(6))
}
