'use client'

import { useCallback, useEffect, useState } from 'react'
import { connectUtilityOperator, disconnectUtilityOperator, dismissUtilityDraft, getUtilityInbox, importUtilityDraft } from '@/app/actions/casasmart'
import { findUtilityOperator, utilityOperators, utilityServiceLabels } from '@/lib/utility-operators'

export function UtilityOperatorInbox({ onImported, referenceEnabled }: { onImported: () => Promise<void>; referenceEnabled: boolean }) {
  const [data, setData] = useState<Awaited<ReturnType<typeof getUtilityInbox>> | null>(null)
  const [operatorKey, setOperatorKey] = useState<string>(utilityOperators[0].key)
  const [service, setService] = useState<string>(utilityOperators[0].services[0])
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  const refresh = useCallback(async () => { setData(await getUtilityInbox()) }, [])
  useEffect(() => {
    let active = true
    const load = () => { void getUtilityInbox().then(value => { if (active) setData(value) }).catch(() => {
      if (active) setError('Nu am putut încărca facturile primite.')
    }) }
    load()
    const timer = window.setInterval(() => { if (document.visibilityState === 'visible') load() }, 60000)
    return () => { active = false; window.clearInterval(timer) }
  }, [])
  async function run(task: () => Promise<unknown>, success: string, imported = false) {
    setBusy(true); setError(''); setMessage('')
    try { await task(); await refresh(); if (imported) await onImported(); setMessage(success); return true }
    catch (e) { setError(e instanceof Error ? e.message : 'Operațiunea nu a reușit.'); return false }
    finally { setBusy(false) }
  }
  const operator = findUtilityOperator(operatorKey) ?? utilityOperators[0]
  return <section className="panel utility-card utility-inbox">
    <div className="panel-heading"><div><span className="panel-kicker">FACTURI PRIMITE</span><h2>Operatorii tăi</h2></div></div>
    <p className="field-note">Alege operatorul și serviciul. Facturile redirecționate către adresa dedicată apar aici pentru verificare.</p>
    {error && <p className="form-error" role="alert">{error}</p>}
    {message && <p className="field-note" role="status">{message}</p>}
    {!data && <p role="status">Se încarcă…</p>}
    {data && !data.configured && <>
      <p className="field-note" role="status">Primirea automată nu este activată complet. Importul manual rămâne disponibil.</p>
      <ul className="utility-inbox-config-status" aria-label="Starea configurării Resend">
        <li>Domeniu de primire: {data.configurationStatus.domain ? 'configurat' : 'lipsește'}</li>
        <li>Cheie pentru e-mailuri primite: {data.configurationStatus.inboundApiKey ? 'configurată' : 'lipsește'}</li>
        <li>Secret webhook: {data.configurationStatus.webhookSecret ? 'configurat' : 'lipsește sau are format invalid'}</li>
      </ul>
      <details className="utility-inbox-setup">
        <summary>Pașii pentru activare</summary>
        <ol>
          <li>În Resend, deschide <strong>Emails → Receiving</strong> și copiază domeniul de recepție, de exemplu <code>xuaplau.resend.app</code>. Pentru test poți folosi domeniul gratuit Resend; nu ai nevoie de domeniu propriu. Copiază doar partea de după <code>@</code>: <code>&lt;anything&gt;</code> este un substituent, nu textul de introdus. CasaSmart va genera adresa completă.</li>
          <li>În Resend → <strong>Webhooks</strong>, adaugă adresa <code>https://casasmart-setup.vercel.app/api/webhooks/utility-inbox</code>, bifează doar <code>email.received</code> și copiază secretul de semnare care începe cu <code>whsec_</code>.</li>
          <li>În Resend → <strong>API keys</strong>, creează o cheie separată pentru facturile primite și alege <strong>Full access</strong>. Receiving cere acest nivel de acces. Nu folosi cheia <code>RESEND_API_KEY</code> pentru resetarea parolei; aceea este separată și are acces de trimitere. Pentru siguranță, folosește un team Resend dedicat CasaSmart dacă ai această opțiune.</li>
          <li>În <a href="https://vercel.com/soaresoare88-3085s-projects/casasmart-setup/settings/environment-variables" target="_blank" rel="noreferrer">Vercel → Settings → Environment Variables</a>, caută fiecare nume în listă. Dacă există deja, apasă <strong>⋯ → Edit</strong> și lipește valoarea în câmpul <strong>Value</strong>; nu crea un rând duplicat. Dacă lipsește, apasă <strong>Add New</strong>. Setează în <strong>Production</strong>: domeniul Resend în <code>INVOICE_INBOUND_DOMAIN</code>, cheia nouă în <code>RESEND_INBOUND_API_KEY</code> și codul <code>whsec_...</code> în <code>INVOICE_INBOUND_WEBHOOK_SECRET</code>.</li>
          <li>Salvează fiecare valoare, apoi apasă <strong>Redeploy</strong> în Vercel și reîncarcă această pagină.</li>
        </ol>
        <p className="field-note">Cheia API și secretul webhookului se introduc direct în Vercel. Nu le trimite în chat și nu le pune în câmpurile aplicației.</p>
      </details>
    </>}
    {data?.configured && <>
      <form className="utility-form modal-form" action={async form => {
        await run(() => connectUtilityOperator(operatorKey, service, String(form.get('label') ?? '')), 'Adresa de primire a fost creată.')
      }}>
        <label>Operator<select value={operatorKey} onChange={event => {
          const key = event.target.value; setOperatorKey(key); setService(findUtilityOperator(key)?.services[0] ?? 'other')
        }}>{utilityOperators.map(o => <option key={o.key} value={o.key}>{o.name}</option>)}</select></label>
        <label>Serviciu<select value={service} onChange={event => setService(event.target.value)}>
          {operator.services.map(s => <option key={s} value={s}>{utilityServiceLabels[s]}</option>)}</select></label>
        <label>Loc de consum<input name="label" maxLength={80} placeholder="Acasă" /></label>
        <button className="button button-primary" disabled={busy}>Creează adresă de primire</button>
      </form>
      {data.connections.map(c => <div className="utility-bill" key={c.id}>
        <strong>{findUtilityOperator(c.operatorKey)?.name} · {c.label}</strong>
        <p className="field-note">{utilityServiceLabels[c.serviceType]}</p>
        <label>Adresă de redirecționare<input readOnly value={c.address} onFocus={e => e.currentTarget.select()} /></label>
        <p className="field-note">Creează o regulă care redirecționează doar facturile acestui operator. Dacă Gmail cere confirmarea adresei, deschide Resend → Emails → Receiving și confirmă linkul primit acolo. CasaSmart nu afișează aceste mesaje.</p>
        <div className="utility-actions"><button className="text-button" type="button" onClick={async () => {
          try { await navigator.clipboard.writeText(c.address); setMessage('Adresa a fost copiată.') }
          catch { setError('Selectează și copiază manual adresa.') }
        }}>Copiază adresa</button><button className="text-button" type="button" disabled={busy} onClick={() => {
          if (window.confirm('Oprești primirea pentru acest loc de consum?')) void run(() => disconnectUtilityOperator(c.id), 'Primirea a fost oprită.')
        }}>Oprește primirea</button></div>
      </div>)}
      {data.drafts.map(draft => {
        const c = data.connections.find(connection => connection.id === draft.connectionId)
        if (!c) return null
        return <article className="utility-bill" key={draft.id}>
          <strong>De verificat · {findUtilityOperator(c.operatorKey)?.name} · {c.label}</strong>
          <p className="field-note">Datele sunt extrase automat. Compară suma și scadența cu factura originală înainte de salvare.</p>
          <form className="utility-form modal-form" action={async form => {
            await run(() => importUtilityDraft(draft.id, { amount: Number(form.get('amount')), dueDate: String(form.get('dueDate')),
              billingPeriod: String(form.get('billingPeriod')), reference: String(form.get('reference') ?? '') }), 'Factura a fost adăugată.', true)
          }}>
            <label>Suma (lei)<input type="number" name="amount" min="0.01" step="0.01" required defaultValue={draft.amount ?? ''} /></label>
            <div className="form-two"><label>Scadență<input type="date" name="dueDate" required defaultValue={draft.dueDate ?? ''} /></label>
              <label>Luna facturii<input type="month" name="billingPeriod" required defaultValue={draft.billingPeriod ?? ''} /></label></div>
            {referenceEnabled && <label>Referință opțională<input name="reference" maxLength={120} autoComplete="off" /></label>}
            <div className="utility-actions"><button className="button button-primary" disabled={busy}>Confirmă factura</button>
              <button type="button" className="text-button" disabled={busy} onClick={() => void run(() => dismissUtilityDraft(draft.id), 'Factura a fost eliminată din inbox.')}>Respinge</button></div>
          </form>
        </article>
      })}
    </>}
    <p className="field-note">Conectarea directă la contul operatorului necesită o integrare oficială. Redirecționarea e-mailului funcționează separat.</p>
  </section>
}
