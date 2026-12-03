'use client'

import { useState } from 'react'
import { ScanBarcode, Search } from 'lucide-react'
import { lookupBarcode } from '@/app/actions/casasmart'
import { BarcodeScanner } from '@/components/barcode-scanner'

export type InventoryFormValues = {
  name: string
  category: string
  quantity: string
  unit: string
  minimum: string
  barcode: string
  expiresOn: string
  storage: string
  store: string
}

type LookupState =
  | { status: 'idle' }
  | { status: 'loading' }
  | { status: 'found'; label: string; imageUrl: string | null }
  | { status: 'missing' }
  | { status: 'error'; message: string }

const units = [
  { value: 'buc', label: 'bucăți' },
  { value: 'l', label: 'litri' },
  { value: 'kg', label: 'kilograme' },
  { value: 'pachet', label: 'pachete' },
]

export function InventoryForm({
  initialValues, categories, busy, submitLabel, onSubmit,
}: {
  initialValues: InventoryFormValues
  categories: string[]
  busy: boolean
  submitLabel: string
  onSubmit: (values: InventoryFormValues) => void
}) {
  const [values, setValues] = useState(initialValues)
  const [lookup, setLookup] = useState<LookupState>({ status: 'idle' })
  const [scanning, setScanning] = useState(false)

  function updateField(field: keyof InventoryFormValues, value: string) {
    setValues((current) => ({ ...current, [field]: value }))
  }

  async function findProduct(code: string) {
    setLookup({ status: 'loading' })
    try {
      const product = await lookupBarcode(code)
      if (!product) {
        setLookup({ status: 'missing' })
        return
      }
      setValues((current) => ({ ...current, barcode: code, name: current.name || product.name }))
      setLookup({ status: 'found', label: product.brand ? `${product.name} · ${product.brand}` : product.name, imageUrl: product.imageUrl })
    } catch (error) {
      setLookup({ status: 'error', message: error instanceof Error ? error.message : 'Nu am putut căuta produsul.' })
    }
  }

  function handleDetected(code: string) {
    setScanning(false)
    updateField('barcode', code)
    void findProduct(code)
  }

  return (
    <form className="modal-form" onSubmit={(event) => { event.preventDefault(); onSubmit(values) }}>
      {scanning && <BarcodeScanner onDetected={handleDetected} onClose={() => setScanning(false)} />}

      <label>Numele produsului
        <input required maxLength={100} value={values.name} onChange={(event) => updateField('name', event.target.value)} placeholder="ex. Detergent de vase" />
      </label>

      <div className="barcode-field">
        <label>Cod de bare <span className="optional">opțional</span>
          <input inputMode="numeric" maxLength={14} value={values.barcode} onChange={(event) => updateField('barcode', event.target.value)} placeholder="ex. 5941234567890" />
        </label>
        <div className="barcode-actions">
          <button type="button" className="button button-outline" onClick={() => findProduct(values.barcode.trim())} disabled={values.barcode.trim().length < 8 || lookup.status === 'loading'}>
            <Search size={15} aria-hidden="true" />Caută produsul
          </button>
          <button type="button" className="button button-outline" onClick={() => setScanning(true)}>
            <ScanBarcode size={15} aria-hidden="true" />Scanează
          </button>
        </div>
      </div>

      {lookup.status === 'loading' && <p className="form-hint" role="status">Caut produsul după codul de bare…</p>}
      {lookup.status === 'found' && (
        <p className="form-hint form-hint-success" role="status">
          {lookup.imageUrl && <img className="product-thumb" src={lookup.imageUrl} alt="" />}
          <span>Am găsit: {lookup.label}</span>
        </p>
      )}
      {lookup.status === 'missing' && <p className="form-hint" role="status">Produsul nu există în baza de date publică. Completează denumirea manual.</p>}
      {lookup.status === 'error' && <p className="form-hint form-hint-error" role="alert">{lookup.message}</p>}

      <div className="form-two">
        <label>Categorie
          <select value={values.category} onChange={(event) => updateField('category', event.target.value)}>
            {categories.map((item) => <option key={item}>{item}</option>)}
          </select>
        </label>
        <label>Unitate
          <select value={values.unit} onChange={(event) => updateField('unit', event.target.value)}>
            {units.map((unit) => <option key={unit.value} value={unit.value}>{unit.label}</option>)}
          </select>
        </label>
      </div>

      <div className="form-two">
        <label>Cantitate
          <input type="number" min="0" step="0.1" required value={values.quantity} onChange={(event) => updateField('quantity', event.target.value)} />
        </label>
        <label>Stoc minim
          <input type="number" min="0" step="0.1" required value={values.minimum} onChange={(event) => updateField('minimum', event.target.value)} />
        </label>
      </div>

      <div className="form-two">
        <label>Data expirării <span className="optional">opțional</span>
          <input type="date" value={values.expiresOn} onChange={(event) => updateField('expiresOn', event.target.value)} />
        </label>
        <label>Loc de depozitare <span className="optional">opțional</span>
          <input maxLength={60} value={values.storage} onChange={(event) => updateField('storage', event.target.value)} placeholder="ex. Frigider, Debara" />
        </label>
      </div>

      <label>Magazin preferat <span className="optional">opțional</span>
        <input maxLength={60} value={values.store} onChange={(event) => updateField('store', event.target.value)} placeholder="ex. Kaufland" />
      </label>

      <button className="button button-primary" type="submit" disabled={busy}>{busy ? 'Se salvează…' : submitLabel}</button>
    </form>
  )
}
