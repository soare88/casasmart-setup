import { validDateOnly, daysUntil } from './vehicle-data'

export type Entry = {
  kind: 'fuel' | 'service' | 'reading'
  date: string
  km: number
  amount: number | null
  cost: number | null
  note: string
  nextKm: number | null
  nextDate: string
}

export function checkEntry(e: Entry, today: string) {
  const meter = (n: number) => Number.isInteger(n) && n >= 0 && n <= 9999999
  if (!['fuel','service','reading'].includes(e.kind) || !meter(e.km) ||
      typeof e.date !== 'string' || !validDateOnly(e.date) || e.date > today ||
      typeof e.note !== 'string' || e.note.length > 200 || typeof e.nextDate !== 'string')
    throw new Error('Verifică data, descrierea și kilometrajul.')
  if (e.cost !== null && (!Number.isFinite(e.cost) || e.cost < 0 || e.cost > 9999999))
    throw new Error('Cost invalid.')
  if (e.kind === 'fuel' ? (e.amount === null || !Number.isFinite(e.amount) || e.amount < 0.001 || e.amount > 10000) : e.amount !== null)
    throw new Error('Cantitate invalidă.')
  if ((e.kind !== 'service' && (e.nextDate || e.nextKm !== null)) ||
      (e.nextDate && (!validDateOnly(e.nextDate) || e.nextDate <= e.date)) ||
      (e.nextKm !== null && (!meter(e.nextKm) || e.nextKm <= e.km)))
    throw new Error('Termenul următor trebuie să fie ulterior reviziei.')
}

export function reminder(e: Entry, mileage: number, today: string) {
  const d = daysUntil(e.nextDate, today)
  const k = e.nextKm === null ? null : e.nextKm - mileage
  if (d === null && k === null) return ''
  const due = (d !== null && d <= 0) || (k !== null && k <= 0)
  return [due ? 'Revizie scadentă' : 'Următoarea revizie', e.nextDate,
    k === null ? '' : k < 0 ? 'depășire cu ' + (-k) + ' km' : k + ' km rămași'].filter(Boolean).join(' · ')
}
