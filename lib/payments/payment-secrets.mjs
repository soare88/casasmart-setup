import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto'

function getKey(env) {
  const value = env.UTILITY_PAYMENT_TOKEN_KEY
  if (typeof value !== 'string') throw new Error('Payment token key is not configured')
  const key = Buffer.from(value, 'base64')
  if (key.length !== 32 || key.toString('base64') !== value) throw new Error('Invalid payment token key')
  return key
}

function aad(scope) {
  for (const field of ['householdId', 'billId', 'paymentId']) {
    if (typeof scope?.[field] !== 'string' || !scope[field]) throw new Error('Invalid payment token scope')
  }
  return Buffer.from(JSON.stringify(['casasmart-payment-token-v1', scope.householdId, scope.billId, scope.paymentId]))
}

export function sealPaymentTokens(tokens, scope, env = process.env) {
  if (typeof tokens?.token !== 'string' || !tokens.token || typeof tokens?.refreshToken !== 'string' || !tokens.refreshToken) throw new Error('Invalid payment tokens')
  const iv = randomBytes(12)
  const cipher = createCipheriv('aes-256-gcm', getKey(env), iv)
  cipher.setAAD(aad(scope))
  const data = Buffer.concat([cipher.update(JSON.stringify(tokens), 'utf8'), cipher.final()])
  return ['v1', iv.toString('base64url'), cipher.getAuthTag().toString('base64url'), data.toString('base64url')].join('.')
}

export function openPaymentTokens(sealed, scope, env = process.env) {
  try {
    const [version, iv, tag, data, extra] = sealed.split('.')
    if (version !== 'v1' || extra !== undefined) throw new Error()
    const nonce = Buffer.from(iv, 'base64url')
    const auth = Buffer.from(tag, 'base64url')
    if (nonce.length !== 12 || auth.length !== 16) throw new Error()
    const decipher = createDecipheriv('aes-256-gcm', getKey(env), nonce)
    decipher.setAAD(aad(scope))
    decipher.setAuthTag(auth)
    return JSON.parse(Buffer.concat([decipher.update(Buffer.from(data, 'base64url')), decipher.final()]).toString('utf8'))
  } catch {
    throw new Error('Payment tokens are unavailable')
  }
}

export function isPaymentTokenKeyConfigured(env = process.env) {
  try { getKey(env); return true } catch { return false }
}
