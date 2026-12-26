import test from 'node:test'
import assert from 'node:assert/strict'

const { isLocalPaymentDemo } = await import('../lib/payments/local-demo.mjs')
const base = {
  CASASMART_LOCAL_DEMO_MODE: 'true', NODE_ENV: 'production',
  DATABASE_URL: 'postgresql://postgres:postgres@127.0.0.1:54321/postgres',
}

test('activează simularea numai pentru baza PostgreSQL temporară de pe localhost', () => {
  assert.equal(isLocalPaymentDemo(base), true)
  assert.equal(isLocalPaymentDemo({ ...base, DATABASE_URL: 'postgresql://postgres:postgres@localhost:54321/postgres' }), false)
  assert.equal(isLocalPaymentDemo({ ...base, DATABASE_URL: 'postgresql://postgres:postgres@example.com:5432/postgres' }), false)
})

test('refuză simularea în Vercel, pe Next dev și fără flag-ul explicit', () => {
  assert.equal(isLocalPaymentDemo({ ...base, VERCEL: '1' }), false)
  assert.equal(isLocalPaymentDemo({ ...base, VERCEL_ENV: 'preview' }), false)
  assert.equal(isLocalPaymentDemo({ ...base, NODE_ENV: 'development' }), false)
  assert.equal(isLocalPaymentDemo({ ...base, CASASMART_LOCAL_DEMO_MODE: 'false' }), false)
})
