import test from 'node:test'
import assert from 'node:assert/strict'

const { filterDiscountOffers, isDiscountOfferUpcoming, normalizeDiscountOffers } = await import('../lib/discount-offers.ts')
const now = new Date('2026-12-22T12:00:00+02:00')

function offer(overrides = {}) {
  return {
    id: 'offer-1', name: 'Bere blondă', brand: 'Skol', quantity: '0,5 l', store: 'Kaufland', branch: 'Kaufland Iași Centru',
    oldPrice: 10, currentPrice: 4, distanceKm: 3.2, branchVerified: true, validFrom: '2026-12-22T00:00:00+02:00',
    validUntil: '2026-12-24T23:59:00+02:00', observedAt: '2026-12-22T10:00:00+02:00', sourceUrl: 'https://magazin.example/oferta/1',
    ...overrides,
  }
}

test('păstrează numai oferte active, verificate pe sucursală și observate astăzi', () => {
  const normalized = normalizeDiscountOffers({ offers: [offer(), offer({ id: 'unverified', branchVerified: false }), offer({ id: 'stale', observedAt: '2026-12-21T23:00:00+02:00' }), offer({ id: 'expired', validUntil: '2026-12-22T08:00:00+02:00' }), offer({ id: 'unsafe', sourceUrl: 'http://magazin.example/oferta' }), offer({ id: 'far', distanceKm: 5.1 })] }, now, 5)
  assert.equal(normalized.length, 1)
  assert.equal(normalized[0].discountPercent, 60)
})

test('calculează procentul din prețuri și filtrează după prag și produs', () => {
  const offers = normalizeDiscountOffers({ offers: [offer(), offer({ id: 'tea', name: 'Ceai verde', brand: 'Lipton', oldPrice: 20, currentPrice: 14 })] }, now, 5)
  assert.deepEqual(filterDiscountOffers(offers, { minimumPercent: 60 }).map((item) => item.name), ['Bere blondă'])
  assert.deepEqual(filterDiscountOffers(offers, { query: 'lipton', minimumPercent: 20 }).map((item) => item.name), ['Ceai verde'])
})

test('respinge prețuri imposibile și feed-uri cu structură greșită', () => {
  assert.deepEqual(normalizeDiscountOffers({ offers: [offer({ oldPrice: 5, currentPrice: 7 }), offer({ currentPrice: 0 })] }, now, 5), [])
  assert.deepEqual(normalizeDiscountOffers({ offers: 'invalid' }, now), [])
})

test('păstrează promoțiile viitoare și le marchează ca neîncepute', () => {
  const normalized = normalizeDiscountOffers({ offers: [offer({ validFrom: '2026-12-23T00:00:00+02:00', sourceLabel: 'catalogul Kaufland' })] }, now, 5)
  assert.equal(normalized.length, 1)
  assert.equal(isDiscountOfferUpcoming(normalized[0], now), true)
  assert.equal(normalized[0].sourceLabel, 'catalogul Kaufland')
  assert.equal(filterDiscountOffers(normalized, { query: 'salam', minimumPercent: 50 }).length, 0)
  assert.equal(filterDiscountOffers(normalized, { query: 'bere', minimumPercent: 50 }).length, 1)
})
