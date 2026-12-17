import { createHash, timingSafeEqual } from 'node:crypto'

export function isAuthorizedCron(authorization, secret) {
  if (typeof secret !== 'string' || secret.length < 32 || typeof authorization !== 'string') return false
  const hash = (value) => createHash('sha256').update(value, 'utf8').digest()
  return timingSafeEqual(hash(authorization), hash('Bearer ' + secret))
}
