import { createHmac, hkdfSync, timingSafeEqual } from 'node:crypto'

const lifetimeMs = 5 * 60_000
function signature(details, expiresAt, env) {
  const raw = env.UTILITY_PAYMENT_TOKEN_KEY
  const key = typeof raw === 'string' ? Buffer.from(raw, 'base64') : Buffer.alloc(0)
  if (key.length !== 32 || key.toString('base64') !== raw) throw new Error('Payment quote key unavailable')
  const signingKey = Buffer.from(hkdfSync('sha256', key, Buffer.alloc(0), 'casasmart-payment-quote-v1', 32))
  return createHmac('sha256', signingKey).update(JSON.stringify([expiresAt, details])).digest()
}

export function createPaymentQuote(details, now = Date.now(), env = process.env) {
  const expiresAt = now + lifetimeMs
  return 'v1.' + expiresAt + '.' + signature(details, expiresAt, env).toString('base64url')
}

export function verifyPaymentQuote(token, details, now = Date.now(), env = process.env) {
  if (typeof token !== 'string' || token.length > 100) return false
  const match = token.match(/^v1\.(\d{13})\.([A-Za-z0-9_-]{43})$/)
  if (!match) return false
  const expiresAt = Number(match[1])
  if (expiresAt <= now || expiresAt > now + lifetimeMs) return false
  try {
    const expected = signature(details, expiresAt, env)
    const actual = Buffer.from(match[2], 'base64url')
    return actual.length === expected.length && timingSafeEqual(actual, expected)
  } catch { return false }
}
