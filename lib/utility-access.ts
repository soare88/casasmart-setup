import { cookies } from 'next/headers'
import { createHash, createHmac, timingSafeEqual } from 'node:crypto'

export const UTILITIES_ACCESS_COOKIE = 'casasmart-utilities-access'
const LINK_TOKEN_PATTERN = /^[A-Za-z0-9_-]{43}$/

function getUtilitiesLinkSecret() {
  const secret = process.env.CASASMART_UTILITIES_LINK_SECRET?.trim()
  return secret && LINK_TOKEN_PATTERN.test(secret) ? secret : null
}

function safeEqual(left: Buffer, right: Buffer) {
  return left.length === right.length && timingSafeEqual(left, right)
}

export function isUtilitiesLinkTokenValid(token: unknown) {
  const secret = getUtilitiesLinkSecret()
  if (!secret || typeof token !== 'string' || !LINK_TOKEN_PATTERN.test(token)) return false
  const expected = createHash('sha256').update(secret).digest()
  const provided = createHash('sha256').update(token).digest()
  return safeEqual(expected, provided)
}

export function getUtilitiesAccessCookieValue() {
  const secret = getUtilitiesLinkSecret()
  if (!secret) return null
  return createHmac('sha256', secret)
    .update('casasmart:utilities:access-cookie:v1')
    .digest('base64url')
}

export async function hasUtilitiesAccessCookie() {
  const expected = getUtilitiesAccessCookieValue()
  if (!expected) return false

  const cookieStore = await cookies()
  const received = cookieStore.get(UTILITIES_ACCESS_COOKIE)?.value
  if (!received) return false

  return safeEqual(
    Buffer.from(expected, 'base64url'),
    Buffer.from(received, 'base64url'),
  )
}
