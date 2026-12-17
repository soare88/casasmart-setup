import test from 'node:test'
import assert from 'node:assert/strict'
import { utilityBillCalendar } from './utility-calendar.mjs'

const bill = { id: '550e8400-e29b-41d4-a716-446655440000', dueDate: '2028-02-29', provider: 'Apă, gaz; curent', amount: '123.45' }
test('calendar contains a stable event and alarms with escaped text', () => {
  const result = utilityBillCalendar(bill, new Date('2026-12-17T12:34:56Z'))
  assert.match(result, /DTSTART;VALUE=DATE:20280229/)
  assert.match(result, /DTSTAMP:20261217T123456Z/)
  assert.ok(result.includes('Apă\\, gaz\\; curent'))
  assert.ok(result.includes('TRIGGER:-P2D'))
  assert.ok(result.includes('TRIGGER:PT9H'))
  assert.ok(result.endsWith('END:VCALENDAR\r\n'))
})
test('folds UTF-8 lines and prevents injected calendar fields', () => {
  const result = utilityBillCalendar({ ...bill, provider: 'Ș'.repeat(100) + '\r\nBEGIN:VEVENT' })
  for (const line of result.split('\r\n')) assert.ok(Buffer.byteLength(line, 'utf8') <= 75)
  assert.equal(result.split('BEGIN:VEVENT').length - 1, 1)
})
test('rejects invalid IDs and dates', () => {
  assert.throws(() => utilityBillCalendar({ ...bill, dueDate: '2027-02-29' }))
  assert.throws(() => utilityBillCalendar({ ...bill, id: 'bad' }))
})
