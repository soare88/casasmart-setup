'use client'

import { useEffect, useState } from 'react'
import { getGuestImportAvailable, importGuestHousehold } from '@/app/actions/casasmart'

export function GuestImportNotice({ onImported }: { onImported: () => Promise<void> }) {
  const [available, setAvailable] = useState(false)
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState('')
  useEffect(() => {
    let active = true
    void getGuestImportAvailable().then(value => { if (active) setAvailable(value) }).catch(() => {})
    return () => { active = false }
  }, [])
  async function importItems() {
    if (!window.confirm('Transferi inventarul și lista de cumpărături ale acestui browser în gospodăria contului?')) return
    setBusy(true)
    try {
      const imported = await importGuestHousehold()
      if (!imported) { setNotice('Transferul nu este disponibil.'); return }
      setAvailable(false); setNotice('Datele de vizitator au fost transferate.'); await onImported()
    } catch { setNotice('Transferul nu a reușit. Încearcă din nou.') }
    finally { setBusy(false) }
  }
  if (!available && !notice) return null
  return <section className="toast-message" role="status">
    {available && <><span>Ai date de vizitator în acest browser.</span><button type="button" className="text-button" disabled={busy} onClick={() => void importItems()}>Transferă în cont</button></>}
    {notice && <span>{notice}</span>}
  </section>
}
