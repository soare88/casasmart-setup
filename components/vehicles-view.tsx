'use client'

import { useCallback, useEffect, useState } from 'react'
import { addVehicleFuelLog, deleteHouseholdVehicle, deleteVehicleFuelLog, getHouseholdVehicles, saveHouseholdVehicle } from '@/app/actions/casasmart'
import { consumptionPer100, daysUntil, upcomingVehicleDeadlines, vehicleFuelTypes } from '@/lib/vehicle-data'

type Vehicle = Awaited<ReturnType<typeof getHouseholdVehicles>>['vehicles'][number]
const deadlines = [['itpDate', 'ITP'], ['rcaDate', 'RCA'], ['cascoDate', 'CASCO'], ['vignetteDate', 'Rovinietă']] as const
function todayInRomania() {
  return new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Bucharest', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date())
}
function calendarDownload(name: string, label: string, date: string) {
  const escape = (s: string) => s.replace(/\\/g, '\\\\').replace(/\r?\n/g, '\\n').replace(/,/g, '\\,').replace(/;/g, '\\;')
  const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '')
  const content = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//CasaSmart//Auto//RO', 'BEGIN:VEVENT',
    'UID:' + crypto.randomUUID() + '@casasmart', 'DTSTAMP:' + stamp, 'DTSTART;VALUE=DATE:' + date.replace(/-/g, ''),
    'SUMMARY:' + escape(label + ' · ' + name), 'BEGIN:VALARM', 'TRIGGER:-P7D', 'ACTION:DISPLAY',
    'DESCRIPTION:' + escape(label + ' expiră curând'), 'END:VALARM', 'END:VEVENT', 'END:VCALENDAR', ''].join('\r\n')
  const url = URL.createObjectURL(new Blob([content], { type: 'text/calendar;charset=utf-8' }))
  const a = document.createElement('a'); a.href = url; a.download = 'casasmart-auto.ics'; a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export function VehiclesView() {
  const [data, setData] = useState<Awaited<ReturnType<typeof getHouseholdVehicles>> | null>(null)
  const [editing, setEditing] = useState<Vehicle | 'new' | null>(null)
  const [fuelFor, setFuelFor] = useState<string | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const refresh = useCallback(async () => { setData(await getHouseholdVehicles()) }, [])
  useEffect(() => { void refresh().catch(() => setError('Nu am putut încărca vehiculele. Reîncarcă pagina.')) }, [refresh])
  async function run(task: () => Promise<unknown>) {
    setBusy(true); setError('')
    try { await task(); await refresh(); return true }
    catch (e) { setError(e instanceof Error ? e.message : 'Operațiunea a eșuat.'); return false }
    finally { setBusy(false) }
  }
  const current = editing && editing !== 'new' ? editing : null
  const today = todayInRomania()
  return <section className="content-section">
    <div className="section-heading"><div><p className="eyebrow">GOSPODĂRIA MEA</p><h1>Auto</h1>
      <p className="welcome-subtitle">Urmărește kilometrajul, documentele și consumul vehiculelor.</p></div>
      <button className="button button-primary" type="button" onClick={() => setEditing('new')}>Adaugă vehicul</button></div>
    {error && <p className="toast-message" role="alert">{error}</p>}
    {editing && <section className="panel utility-card"><h2>{current ? 'Editează vehiculul' : 'Vehicul nou'}</h2>
      <form className="utility-form modal-form" key={current?.id ?? 'new'} action={async form => {
        const get = (key: string) => String(form.get(key) ?? '')
        const ok = await run(() => saveHouseholdVehicle(current?.id ?? null, {
          name: get('name'), plate: get('plate'), fuel: get('fuel'), mileage: Number(get('mileage')),
          itpDate: get('itpDate'), rcaDate: get('rcaDate'), cascoDate: get('cascoDate'), vignetteDate: get('vignetteDate'),
        }))
        if (ok) setEditing(null)
      }}>
        <label>Nume / model<input name="name" required maxLength={80} defaultValue={current?.name} placeholder="ex. Dacia Duster" /></label>
        <div className="form-two"><label>Număr de înmatriculare <span className="optional">opțional</span><input name="plate" maxLength={20} defaultValue={current?.plate} /></label>
          <label>Kilometraj (km)<input name="mileage" type="number" min="0" max="9999999" step="1" required defaultValue={current?.mileage ?? 0} /></label></div>
        <label>Combustibil<select name="fuel" defaultValue={current?.fuel ?? 'benzină'}>{vehicleFuelTypes.map(f => <option key={f}>{f}</option>)}</select></label>
        <div className="form-two">{deadlines.map(([key, label]) => <label key={key}>Expirare {label} <span className="optional">opțional</span>
          <input name={key} type="date" defaultValue={current?.[key] ?? ''} /></label>)}</div>
        <div className="utility-actions"><button className="button button-primary" disabled={busy}>Salvează</button>
          <button className="text-button" type="button" onClick={() => setEditing(null)}>Anulează</button></div>
      </form></section>}
    {!data && !error && <p role="status">Se încarcă…</p>}
    {data?.vehicles.length === 0 && <p className="utility-empty">Adaugă primul vehicul pentru a urmări termenele.</p>}
    {data && data.vehicles.length > 0 && (() => {
      const deadlines = upcomingVehicleDeadlines(data.vehicles, today)
      return <section className="panel utility-card" aria-labelledby="vehicle-deadlines-title">
        <div className="panel-heading"><div><span className="panel-kicker">ÎN URMĂTOARELE 30 DE ZILE</span>
          <h2 id="vehicle-deadlines-title">Termene auto</h2></div></div>
        {deadlines.length === 0 ? <p className="field-note">Nu ai termene apropiate pentru vehiculele salvate.</p> : deadlines.map(item =>
          <div className="utility-bill" key={`${item.vehicleId}-${item.label}`}>
            <strong>{item.label}</strong> · {item.vehicleName} · {item.date}
            <p className="field-note" role="status">{item.days < 0 ? `Expirat de ${-item.days} zile` : item.days === 0 ? 'Expiră astăzi' : `Mai sunt ${item.days} zile`}</p>
            <button type="button" className="text-button" onClick={() => calendarDownload(item.vehicleName, item.label, item.date)}>Adaugă în calendar</button>
          </div>
        )}
      </section>
    })()}
    <div className="utilities-grid">{data?.vehicles.map(v => {
      const logs = data.logs.filter(l => l.vehicleId === v.id)
      const totals = data.totals.find(t => t.vehicleId === v.id)
      const totalKm = Number(totals?.km ?? 0)
      const totalLitres = Number(totals?.litres ?? 0)
      const average = consumptionPer100(totalKm, totalLitres)
      return <article className="panel utility-card" key={v.id}>
        <div className="panel-heading"><div><span className="panel-kicker">VEHICUL</span><h2>{v.name}</h2></div></div>
        <p>{v.plate ? v.plate + ' · ' : ''}{v.fuel} · {v.mileage.toLocaleString('ro-RO')} km</p>
        <Journal v={v} rows={data.journal.filter(r => r.vehicleId === v.id)} today={today} busy={busy} run={run} />
        {deadlines.map(([key, label]) => {
          const date = v[key]; if (!date) return null
          const days = daysUntil(date, today)
          return <div className="utility-bill" key={key}><strong>{label}</strong> · {date}
            <p className="field-note" role="status">{days === null ? '' : days < 0 ? 'Expirat' : days === 0 ? 'Expiră astăzi' : 'Mai sunt ' + days + ' zile'}</p>
            <button type="button" className="text-button" onClick={() => calendarDownload(v.name, label, date)}>Adaugă în calendar</button>
          </div>
        })}
        <div className="utility-bill"><strong>Consum măsurat separat</strong>
          <p className="field-note">{average === null ? 'Introdu distanța și litrii consumați. Alimentările parțiale nu se includ automat.' : average.toLocaleString('ro-RO') + ' l/100 km din ' + totalKm.toLocaleString('ro-RO') + ' km înregistrați'}</p>
          <button className="text-button" type="button" onClick={() => setFuelFor(fuelFor === v.id ? null : v.id)}>Înregistrează consum</button>
          {fuelFor === v.id && <form className="utility-form modal-form" action={async f => {
            const ok = await run(() => addVehicleFuelLog(v.id, Number(f.get('km')), Number(f.get('litres')), String(f.get('date'))))
            if (ok) setFuelFor(null)
          }}><div className="form-two"><label>Distanță (km)<input name="km" type="number" min="1" max="100000" required /></label>
            <label>Litri consumați<input name="litres" type="number" min="0.001" max="10000" step="0.001" required /></label></div>
            <label>Data<input name="date" type="date" defaultValue={today} required /></label>
            <button className="button button-primary" disabled={busy}>Salvează consumul</button></form>}
          {logs.slice(0, 5).map(l => <p className="field-note" key={l.id}>{l.date} · {l.km} km · {Number(l.litres)} l
            {' '}<button className="text-button" type="button" disabled={busy} onClick={() => void run(() => deleteVehicleFuelLog(l.id))}>Șterge</button></p>)}
        </div>
        <div className="utility-actions"><button className="text-button" type="button" onClick={() => setEditing(v)}>Editează</button>
          <button className="text-button" type="button" disabled={busy} onClick={() => {
            if (window.confirm('Ștergi vehiculul și întregul jurnal auto?')) void run(() => deleteHouseholdVehicle(v.id))
          }}>Șterge vehiculul</button></div>
      </article>
    })}</div>
  </section>
}
import { addAutoEntry, removeAutoEntry } from '@/app/actions/casasmart'
import { reminder, type Entry } from '@/lib/auto-journal'

const names = { fuel: 'Alimentare', service: 'Revizie', reading: 'Kilometraj' }
function Journal({ v, rows, today, busy, run }: {
  v: Vehicle
  rows: Awaited<ReturnType<typeof getHouseholdVehicles>>['journal']
  today: string
  busy: boolean
  run: (task: () => Promise<unknown>) => Promise<boolean>
}) {
  const [kind, setKind] = useState<Entry['kind'] | null>(null)
  const service = rows.find(row => row.kind === 'service')
  const status = service && reminder(service, v.mileage, today)
  const total = rows.reduce((sum, row) => sum + Math.round((row.cost ?? 0) * 100), 0)
  return <section className="utility-bill">
    <strong>Jurnal auto · {(total / 100).toLocaleString('ro-RO', { style: 'currency', currency: 'RON' })}</strong>
    {status && <p role="status"><strong>{status}</strong></p>}
    {service?.nextDate && <button className="text-button" type="button" onClick={() => calendarDownload(v.name, 'Revizie', service.nextDate)}>Revizia în calendar</button>}
    <div className="utility-actions">{(Object.keys(names) as Entry['kind'][]).map(k =>
      <button key={k} className="text-button" type="button" disabled={busy} aria-pressed={kind === k}
        onClick={() => setKind(k)}>+ {k === 'fuel' && v.fuel === 'electric' ? 'Încărcare' : names[k]}</button>)}</div>
    {kind && <form key={kind} className="utility-form modal-form" onSubmit={async event => {
      event.preventDefault()
      const f = new FormData(event.currentTarget)
      const num = (key: string) => f.get(key) ? Number(f.get(key)) : null
      const ok = await run(() => addAutoEntry(v.id, { kind, km: Number(f.get('km')), date: String(f.get('date')),
        amount: num('amount'), cost: num('cost'), note: String(f.get('note') ?? ''),
        nextKm: num('nextKm'), nextDate: String(f.get('nextDate') ?? '') }))
      if (ok) setKind(null)
    }}>
      <div className="form-two">
        <label>Data<input type="date" name="date" defaultValue={today} max={today} required /></label>
        <label>Kilometraj la bord<input type="number" name="km" min="0" max="9999999" defaultValue={v.mileage} required /></label>
      </div>
      {kind === 'fuel' && <label>{v.fuel === 'electric' ? 'Energie (kWh)' : 'Cantitate (litri)'}<input type="number" name="amount" min="0.001" max="10000" step="0.001" required /></label>}
      {kind !== 'reading' && <label>Cost total (lei)<input type="number" name="cost" min="0" max="9999999" step="0.01" /></label>}
      <label>Observații<input name="note" maxLength={200} placeholder={kind === 'service' ? 'Ulei, filtre, manoperă' : ''} /></label>
      {kind === 'service' && <>
        <p className="field-note">Introdu limitele din planul de întreținere. Prima limită atinsă declanșează avertizarea. Această revizie înlocuiește termenul anterior.</p>
        <div className="form-two"><label>Următoarea revizie la (km)<input type="number" name="nextKm" min="1" max="9999999" /></label>
        <label>Sau până la data<input type="date" name="nextDate" /></label></div>
      </>}
      <button className="button button-primary" disabled={busy}>Salvează în jurnal</button>
      <button type="button" className="text-button" disabled={busy} onClick={() => setKind(null)}>Anulează</button>
    </form>}
    {rows.length > 0 && <details><summary>Istoric ({rows.length})</summary>
      {rows.map(r => <div key={r.id} className="utility-bill">
        <strong>{r.unit === 'kWh' && r.kind === 'fuel' ? 'Încărcare' : names[r.kind]}</strong> · {r.date} · {r.km.toLocaleString('ro-RO')} km
        {r.amount !== null && ' · ' + r.amount + ' ' + r.unit}
        {r.cost !== null && ' · ' + r.cost + ' lei'}
        {r.note && <p style={{overflowWrap:'anywhere'}}>{r.note}</p>}
        <button className="text-button" type="button" disabled={busy} onClick={() => {
          if (confirm('Ștergi înregistrarea? Kilometrajul curent rămâne neschimbat.')) void run(() => removeAutoEntry(r.id))
        }}>Șterge</button>
      </div>)}</details>}
    <p className="field-note">Verificări oficiale · <a target="_blank" rel="noreferrer" href="https://prog.rarom.ro/rarpol/rarpol.asp?job=completare">ITP la RAR</a> · <a target="_blank" rel="noreferrer" href="https://www.aida.info.ro/ro/politerca/cautare">RCA în AIDA</a></p>
  </section>
}
