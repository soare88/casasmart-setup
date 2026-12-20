'use client'

import { useState } from 'react'
import { parseUtilityBillText } from '@/lib/utility-bill-text.mjs'

type Draft = ReturnType<typeof parseUtilityBillText>
const labels: Record<keyof Draft, string> = {
  provider: 'Furnizor', amount: 'Valoare RON', dueDate: 'Scadență',
  billingPeriod: 'Luna facturii', reference: 'Referință', serviceType: 'Tip utilitate',
}
const services: Record<string, string> = {
  electricity: 'Electricitate', gas: 'Gaze', water: 'Apă', internet: 'Internet', mobile: 'Telefonie mobilă',
}

export function UtilityBillTextImport({ onApply, referenceEnabled }: {
  onApply: (draft: Draft) => void
  referenceEnabled: boolean
}) {
  const [text, setText] = useState('')
  const [draft, setDraft] = useState<Draft | null>(null)
  const [notice, setNotice] = useState('')

  function parse() {
    try {
      const result = parseUtilityBillText(text)
      if (!referenceEnabled) delete result.reference
      setDraft(result)
      setNotice(Object.keys(result).length ? '' : 'Nu am identificat câmpuri clare. Completează factura manual.')
    } catch {
      setDraft(null)
      setNotice('Textul nu poate fi procesat. Verifică lungimea lui.')
    }
  }
  return <details className="utility-text-import">
    <summary>Completează din textul facturii</summary>
    <p className="field-note">Lipește textul copiat din factură. Este analizat pe acest dispozitiv. Verifică sugestiile înainte de salvare.</p>
    <label>Textul facturii<textarea value={text} maxLength={20000} rows={5}
      onChange={event => { setText(event.target.value); setDraft(null); setNotice('') }}
      placeholder={'Furnizor: ...\nTotal de plată: ... lei\nScadență: ...'} /></label>
    <button className="text-button" type="button" disabled={!text.trim()} onClick={parse}>Identifică datele</button>
    {notice && <p className="field-note" role="status">{notice}</p>}
    {draft && Object.keys(draft).length > 0 && <div>
      <ul>{(Object.entries(draft) as [keyof Draft, string][]).map(([key, value]) =>
        <li key={key}>{labels[key]} · {key === 'serviceType' ? services[value] ?? value : value}</li>)}</ul>
      <p className="field-note">Datele identificate vor înlocui câmpurile corespunzătoare din formular.</p>
      <button className="button button-primary" type="button" onClick={() => {
        onApply(draft); setText(''); setDraft(null); setNotice('Formular completat. Verifică datele înainte de salvare.')
      }}>Completează formularul</button>
    </div>}
  </details>
}
