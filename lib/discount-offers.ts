export type DiscountOffer = {
  id: string
  name: string
  brand: string
  quantity: string
  store: string
  branch: string
  distanceKm: number
  oldPrice: number
  currentPrice: number
  discountPercent: number
  validFrom: string
  validUntil: string
  observedAt: string
  sourceUrl: string
  sourceLabel: string
}

export type DiscountOfferFeed = {
  offers: DiscountOffer[]
  status: 'ready' | 'unconfigured' | 'unavailable' | 'needs-location'
  updatedAt: string | null
  radiusKm: number
  hasHomeLocation: boolean
}

function parseIsoDate(value: unknown) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}T/.test(value)) return null
  const parsed = new Date(value)
  return Number.isNaN(parsed.getTime()) ? null : parsed
}

function bucharestDate(value: Date) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Bucharest', year: 'numeric', month: '2-digit', day: '2-digit' }).format(value)
}

function safeText(value: unknown, maxLength: number) {
  return typeof value === 'string' ? value.trim().slice(0, maxLength) : ''
}

export function isDiscountOfferUpcoming(offer: Pick<DiscountOffer, 'validFrom'>, now = new Date()) {
  return new Date(offer.validFrom).getTime() > now.getTime()
}

export function normalizeDiscountOffers(value: unknown, now = new Date(), radiusKm = 50): DiscountOffer[] {
  if (!value || typeof value !== 'object' || !Array.isArray((value as { offers?: unknown }).offers)) return []
  const today = bucharestDate(now)
  const output: DiscountOffer[] = []
  for (const raw of (value as { offers: unknown[] }).offers) {
    if (!raw || typeof raw !== 'object') continue
    const item = raw as Record<string, unknown>
    const oldPrice = Number(item.oldPrice)
    const currentPrice = Number(item.currentPrice)
    const distanceKm = Number(item.distanceKm)
    const observedAt = parseIsoDate(item.observedAt)
    const validFrom = parseIsoDate(item.validFrom)
    const validUntil = parseIsoDate(item.validUntil)
    const sourceUrl = safeText(item.sourceUrl, 500)
    let isSourceUrlSafe = false
    try { isSourceUrlSafe = new URL(sourceUrl).protocol === 'https:' } catch { /* Invalid links are excluded. */ }
    const store = safeText(item.store, 100)
    const branch = safeText(item.branch, 160)
    const name = safeText(item.name, 200)
    if (item.branchVerified !== true || !store || !branch || !name || !isSourceUrlSafe) continue
    if (!Number.isFinite(oldPrice) || !Number.isFinite(currentPrice) || oldPrice <= currentPrice || currentPrice <= 0) continue
    if (!Number.isFinite(distanceKm) || distanceKm < 0 || distanceKm > radiusKm) continue
    if (!observedAt || !validFrom || !validUntil || validUntil < now || bucharestDate(observedAt) !== today) continue
    const discountPercent = Math.round(((oldPrice - currentPrice) / oldPrice) * 100)
    if (discountPercent < 1 || discountPercent > 95) continue
    output.push({
      id: safeText(item.id, 100) || `${store}-${branch}-${name}-${currentPrice}`,
      name,
      brand: safeText(item.brand, 120),
      quantity: safeText(item.quantity, 80),
      store,
      branch,
      distanceKm,
      oldPrice,
      currentPrice,
      discountPercent,
      validFrom: validFrom.toISOString(),
      validUntil: validUntil.toISOString(),
      observedAt: observedAt.toISOString(),
      sourceUrl,
      sourceLabel: safeText(item.sourceLabel, 120) || `oferta ${store}`,
    })
  }
  return output.sort((a, b) => Number(isDiscountOfferUpcoming(a, now)) - Number(isDiscountOfferUpcoming(b, now))
    || b.discountPercent - a.discountPercent || a.name.localeCompare(b.name, 'ro'))
}

export function filterDiscountOffers(offers: DiscountOffer[], options: { query?: string; minimumPercent?: number }) {
  const normalize = (value: string) => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('ro-RO')
  const query = normalize(options.query?.trim() ?? '')
  const minimumPercent = Math.max(0, Math.min(95, Number(options.minimumPercent) || 0))
  return offers.filter((offer) => offer.discountPercent >= minimumPercent
    && (!query || normalize(`${offer.name} ${offer.brand} ${offer.quantity} ${offer.store} ${offer.branch}`).includes(query)))
}
