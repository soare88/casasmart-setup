export type ExpiryStatus = { tone: 'expired' | 'soon' | 'ok'; label: string }

const DAY_MS = 86_400_000
const dateFormatter = new Intl.DateTimeFormat('ro-RO', { day: 'numeric', month: 'short', year: 'numeric' })
const eventFormatter = new Intl.DateTimeFormat('ro-RO', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })

export function getExpiryStatus(expiresAt: string | null, now: Date = new Date()): ExpiryStatus | null {
  if (!expiresAt) return null
  const days = Math.ceil((new Date(expiresAt).getTime() - now.getTime()) / DAY_MS)
  if (days < 0) return { tone: 'expired', label: 'Expirat' }
  if (days === 0) return { tone: 'soon', label: 'Expiră azi' }
  if (days <= 7) return { tone: 'soon', label: `Expiră în ${days} ${days === 1 ? 'zi' : 'zile'}` }
  return { tone: 'ok', label: `Expiră ${dateFormatter.format(new Date(expiresAt))}` }
}

export function toDateInputValue(expiresAt: string | null) {
  return expiresAt ? expiresAt.slice(0, 10) : ''
}

export function formatEventDate(value: Date | string) {
  return eventFormatter.format(new Date(value))
}
