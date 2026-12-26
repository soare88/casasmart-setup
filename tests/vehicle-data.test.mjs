import test from 'node:test'
import assert from 'node:assert/strict'
import { validDateOnly, daysUntil, consumptionPer100 } from '../lib/vehicle-data.ts'

test('calendar deadlines validate dates and cross leap days', () => {
  assert.equal(validDateOnly('2028-02-29'), true)
  assert.equal(validDateOnly('2027-02-29'), false)
  assert.equal(daysUntil('2028-03-01', '2028-02-28'), 2)
  assert.equal(daysUntil('2027-01-01', '2027-01-02'), -1)
  assert.equal(daysUntil('', '2027-01-02'), null)
})

test('fuel consumption uses total distance and litres', () => {
  assert.equal(consumptionPer100(500, 35), 7)
  assert.equal(consumptionPer100(0, 35), null)
  assert.equal(consumptionPer100(1000, 63.456), 6.35)
})
