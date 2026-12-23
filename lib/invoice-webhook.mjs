import { createHmac, timingSafeEqual } from 'node:crypto'

export function verifyInvoiceWebhook(payload, headers, secret, now = Date.now()) {
  if (!secret?.startsWith('whsec_') || !headers.id || !headers.timestamp || !headers.signature) return false
  if (!/^\d{10}$/.test(headers.timestamp) || Math.abs(now / 1000 - Number(headers.timestamp)) > 300) return false
  const key = Buffer.from(secret.slice(6), 'base64')
  if (!key.length) return false
  const expected = createHmac('sha256', key).update(headers.id + '.' + headers.timestamp + '.' + payload).digest()
  return headers.signature.split(' ').some(part => {
    if (!part.startsWith('v1,')) return false
    const candidate = Buffer.from(part.slice(3), 'base64')
    return candidate.length === expected.length && timingSafeEqual(candidate, expected)
  })
}

export function invoiceRecipientTokens(addresses, domain) {
  if (!Array.isArray(addresses) || !domain) return []
  return [...new Set(addresses.flatMap(address => {
    if (typeof address !== 'string') return []
    const match = address.toLowerCase().match(/^bills-([a-f0-9]{64})@([^@]+)$/)
    return match && match[2] === domain ? [match[1]] : []
  }))]
}

export function unprocessedInvoiceConnections(connections, processedConnectionIds) {
  const processed = new Set(processedConnectionIds)
  return connections.filter(connection => !processed.has(connection.id))
}
