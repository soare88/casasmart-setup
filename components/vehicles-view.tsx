'use client'

import { useCallback, useEffect, useState } from 'react'
import { addVehicleFuelLog, deleteHouseholdVehicle, deleteVehicleFuelLog, getHouseholdVehicles, saveHouseholdVehicle } from '@/app/actions/casasmart'
import { consumptionPer100, daysUntil, vehicleFuelTypes } from '@/lib/vehicle-data'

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
    <div className="utilities-grid">{data?.vehicles.map(v => {
      const logs = data.logs.filter(l => l.vehicleId === v.id)
      const totals = data.totals.find(t => t.vehicleId === v.id)
      const totalKm = Number(totals?.km ?? 0)
      const totalLitres = Number(totals?.litres ?? 0)
      const average = consumptionPer100(totalKm, totalLitres)
      return <article className="panel utility-card" key={v.id}>
        <div className="panel-heading"><div><span className="panel-kicker">VEHICUL</span><h2>{v.name}</h2></div></div>
        <p>{v.plate ? v.plate + ' · ' : ''}{v.fuel} · {v.mileage.toLocaleString('ro-RO')} km</p>
        {deadlines.map(([key, label]) => {
          const date = v[key]; if (!date) return null
          const days = daysUntil(date, today)
          return <div className="utility-bill" key={key}><strong>{label}</strong> · {date}
            <p className="field-note" role="status">{days === null ? '' : days < 0 ? 'Expirat' : days === 0 ? 'Expiră astăzi' : 'Mai sunt ' + days + ' zile'}</p>
            <button type="button" className="text-button" onClick={() => calendarDownload(v.name, label, date)}>Adaugă în calendar</button>
          </div>
        })}
        <div className="utility-bill"><strong>Consum opțional</strong>
          <p className="field-note">{average === null ? 'Nu există înregistrări.' : average.toLocaleString('ro-RO') + ' l/100 km din ' + totalKm.toLocaleString('ro-RO') + ' km înregistrați'}</p>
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
            if (window.confirm('Ștergi vehiculul și istoricul de consum?')) void run(() => deleteHouseholdVehicle(v.id))
          }}>Șterge vehiculul</button></div>
      </article>
    })}</div>
  </section>
}
