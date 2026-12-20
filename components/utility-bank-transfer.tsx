'use client'

import { useEffect, useState } from 'react'
import { getUtilityBankTransferDetails } from '@/app/actions/casasmart'
import { validRomanianIban } from '@/lib/romanian-iban.mjs'

type Details = Extract<Awaited<ReturnType<typeof getUtilityBankTransferDetails>>, { ok: true }>['details']

export function UtilityBankTransfer({ billId, onClose }: { billId: string; onClose: () => void }) {
  const [details, setDetails] = useState<Details | null>(null)
  const [iban, setIban] = useState('')
  const [reference, setReference] = useState('')
  const [notice, setNotice] = useState('Se încarcă datele…')
  useEffect(() => {
    let active = true
    void getUtilityBankTransferDetails(billId).then(result => {
      if (!active) return
      if (!result.ok) { setNotice(result.message); return }
      setDetails(result.details); setReference(result.details.reference ?? ''); setNotice('')
    }).catch(() => { if (active) setNotice('Datele nu pot fi încărcate acum.') })
    return () => { active = false }
  }, [billId])

  async function copy(value: string) {
    try { await navigator.clipboard.writeText(value); setNotice('Copiat în clipboard.') }
    catch { setNotice('Copierea nu este disponibilă. Selectează textul din câmp și copiază-l manual.') }
  }
  const normalizedIban = iban.replace(/\s/g, '').toUpperCase()
  return <section className="utility-form modal-form" aria-label="Date pentru transfer bancar">
    <strong>Date pentru transfer bancar</strong>
    <p className="field-note">Verifică IBAN-ul și beneficiarul pe factura originală. CasaSmart nu inițiază și nu confirmă transferul din aplicația băncii.</p>
    {details && <>
      <label>Furnizor<input value={details.provider} readOnly /></label>
      <label>IBAN de pe factură<input value={iban} onChange={event => setIban(event.target.value)} placeholder="RO…" autoComplete="off" /></label>
      {iban && <p className="field-note" role="status">{validRomanianIban(iban) ? 'Formatul și suma de control sunt valide. Verifică titularul în aplicația băncii.' : 'IBAN-ul românesc nu are un format sau o sumă de control validă.'}</p>}
      <button className="text-button" type="button" disabled={!validRomanianIban(iban)} onClick={() => void copy(normalizedIban)}>Copiază IBAN</button>
      <label>Sumă în RON<input value={details.amount} readOnly /></label>
      <button className="text-button" type="button" onClick={() => void copy(details.amount)}>Copiază suma</button>
      <label>Referința facturii<input value={reference} onChange={event => setReference(event.target.value)} maxLength={120} autoComplete="off" /></label>
      <button className="text-button" type="button" disabled={!reference.trim()} onClick={() => void copy(reference.trim())}>Copiază referința</button>
      <p className="field-note">După confirmarea în bancă, poți marca factura drept achitată în CasaSmart. IBAN-ul introdus aici nu se salvează.</p>
    </>}
    {notice && <p role="status" className="field-note">{notice}</p>}
    <button className="text-button" type="button" onClick={onClose}>Închide</button>
  </section>
}
