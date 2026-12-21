'use client'

import { useEffect, useRef, useState } from 'react'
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
  const [reading, setReading] = useState(false)
  const [scanPdf, setScanPdf] = useState<File | null>(null)
  const [ocrProgress, setOcrProgress] = useState<number | null>(null)
  const cancellation = useRef<AbortController | null>(null)
  useEffect(() => () => { cancellation.current?.abort() }, [])

  async function readImage(file: File) {
    setDraft(null)
    setNotice('')
    setText('')
    setReading(true)
    setOcrProgress(0)
    const controller = new AbortController()
    cancellation.current = controller
    try {
      const { recognizeUtilityBill } = await import('@/lib/utility-bill-ocr')
      const extracted = await recognizeUtilityBill(file, controller.signal, setOcrProgress)
      controller.signal.throwIfAborted()
      setText(extracted)
      const result = parseUtilityBillText(extracted)
      if (!referenceEnabled) delete result.reference
      setDraft(result)
      if (!Object.keys(result).length) setNotice('Nu am identificat câmpuri clare. Corectează textul sau completează manual.')
    } catch (error) {
      setNotice(controller.signal.aborted ? 'Citirea a fost anulată.' :
        error instanceof Error && error.message.startsWith('Pentru OCR') ? error.message :
        'Imaginea nu a putut fi citită. Verifică formatul și conexiunea sau completează manual.')
    } finally {
      cancellation.current = null
      setOcrProgress(null)
      setReading(false)
    }
  }

  async function readPdf(file: File) {
    setDraft(null)
    setNotice('')
    setText('')
    setScanPdf(null)
    if (file.size > 10 * 1024 * 1024 || !file.name.toLowerCase().endsWith('.pdf')) {
      setNotice('Alege un fișier PDF de cel mult 10 MB.')
      return
    }
    setReading(true)
    try {
      const { getDocument, GlobalWorkerOptions } = await import('pdfjs-dist')
      GlobalWorkerOptions.workerSrc = new URL('pdfjs-dist/build/pdf.worker.min.mjs', import.meta.url).toString()
      const task = getDocument({ data: new Uint8Array(await file.arrayBuffer()) })
      try {
        const pdf = await task.promise
        if (pdf.numPages > 20) throw new Error('Prea multe pagini')
        const lines: string[] = []
        let length = 0
        for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber++) {
          const page = await pdf.getPage(pageNumber)
          const content = await page.getTextContent()
          let line = ''
          for (const item of content.items) {
            if (!('str' in item)) continue
            line += (line ? ' ' : '') + item.str
            if (item.hasEOL) { lines.push(line); line = '' }
          }
          if (line) lines.push(line)
          length = lines.join('\n').length
          if (length > 20000) throw new Error('Text prea lung')
          page.cleanup()
        }
        const extracted = lines.join('\n').trim()
        if (!extracted) {
          setScanPdf(file)
          setNotice('PDF-ul nu conține text selectabil. Poți încerca citirea scanării.')
        }
        else {
          setText(extracted)
          const result = parseUtilityBillText(extracted)
          if (!referenceEnabled) delete result.reference
          setDraft(result)
          if (!Object.keys(result).length) setNotice('Nu am identificat câmpuri clare. Verifică textul sau completează manual.')
        }
      } finally { await task.destroy() }
    } catch (error) {
      setNotice(error instanceof Error && error.name === 'PasswordException'
        ? 'PDF-ul este protejat cu parolă. Folosește o copie neprotejată.'
        : 'PDF-ul nu a putut fi citit. Folosește un document de maximum 20 de pagini sau completează manual.')
    } finally { setReading(false) }
  }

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
    <summary>Completează din PDF, fotografie sau text</summary>
    <p className="field-note">Alege un PDF, o fotografie sau lipește textul facturii. Citirea se face pe acest dispozitiv. Verifică sugestiile înainte de salvare.</p>
    <label>Factura PDF<input type="file" accept=".pdf,application/pdf" disabled={reading} onChange={event => {
      const file = event.target.files?.[0]
      event.target.value = ''
      if (file) void readPdf(file)
    }} /></label>
    <label>Fotografie factură<input type="file" accept="image/jpeg,image/png,image/webp" disabled={reading} onChange={event => {
      const file = event.target.files?.[0]
      event.target.value = ''
      setScanPdf(null)
      if (file) void readImage(file)
    }} /></label>
    {scanPdf && !reading && <button className="text-button" type="button" onClick={() => { const file = scanPdf; setScanPdf(null); void readImage(file) }}>Citește PDF-ul scanat</button>}
    {reading && <p className="field-note" role="status">{ocrProgress === null ? 'Se citește factura…' : 'Se citește imaginea… ' + Math.round(ocrProgress * 100) + '%'}
      {ocrProgress !== null && <button className="text-button" type="button" onClick={() => cancellation.current?.abort()}>Anulează citirea</button>}</p>}
    <label>Textul facturii<textarea value={text} maxLength={20000} rows={5} disabled={reading}
      onChange={event => { setText(event.target.value); setDraft(null); setNotice('') }}
      placeholder={'Furnizor: ...\nTotal de plată: ... lei\nScadență: ...'} /></label>
    <button className="text-button" type="button" disabled={reading || !text.trim()} onClick={parse}>Identifică datele</button>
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
