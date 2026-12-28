import test from 'node:test'
import assert from 'node:assert/strict'
import { validDateOnly, daysUntil, consumptionPer100, upcomingVehicleDeadlines } from '../lib/vehicle-data.ts'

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

test('upcoming vehicle deadlines include expired items and sort by urgency', () => {
  const vehicles = [
    { id: 'car-b', name: 'Toyota', itpDate: '', rcaDate: '2027-01-03', cascoDate: '', vignetteDate: '' },
    { id: 'car-a', name: 'Dacia', itpDate: '2026-12-20', rcaDate: '2027-01-15', cascoDate: '', vignetteDate: '2027-02-20' },
  ]
  const result = upcomingVehicleDeadlines(vehicles, '2026-12-26')
  assert.deepEqual(result.map(item => [item.vehicleName, item.label, item.days]), [
    ['Dacia', 'ITP', -6],
    ['Toyota', 'RCA', 8],
    ['Dacia', 'RCA', 20],
  ])
})

test('upcoming vehicle deadlines validate the window and keep dates beyond it out', () => {
  const vehicles = [{ id: 'car', name: 'Dacia', itpDate: '', rcaDate: '', cascoDate: '', vignetteDate: '2027-02-01' }]
  assert.deepEqual(upcomingVehicleDeadlines(vehicles, '2026-12-26'), [])
  assert.deepEqual(upcomingVehicleDeadlines(vehicles, 'bad', 30), [])
  assert.deepEqual(upcomingVehicleDeadlines(vehicles, '2026-12-26', 400), [])
})
