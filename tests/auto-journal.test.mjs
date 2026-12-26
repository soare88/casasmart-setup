import test from 'node:test'
import assert from 'node:assert/strict'
import { checkEntry, reminder } from '../lib/auto-journal.ts'
const e = { kind:'service', date:'2026-01-02', km:12000, amount:null, cost:450, note:'Filtre', nextDate:'2027-01-02', nextKm:22000 }
test('Revizia devine scadentă la prima limită', () => {
  checkEntry(e, e.date)
  assert.match(reminder(e, 21999, e.date), /1 km rămași/)
  assert.match(reminder(e, 22000, e.date), /scadentă/)
  assert.match(reminder(e, 12000, e.nextDate), /scadentă/)
})
test('Jurnalul respinge date și valori imposibile', () => {
  for (const change of [{date:'2026-02-29'}, {km:-1}, {cost:-1}, {nextKm:12000}, {nextDate:e.date}, {kind:'fuel',nextKm:null,nextDate:'',amount:0}])
    assert.throws(() => checkEntry({...e,...change}, '2026-12-01'))
})
