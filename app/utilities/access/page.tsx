'use client'

import { useEffect, useState } from 'react'

export default function UtilityAccessPage() {
  const [message, setMessage] = useState('Se verifică linkul privat…')

  useEffect(() => {
    const params = new URLSearchParams(window.location.hash.slice(1))
    const token = params.get('access')
    window.history.replaceState(null, '', window.location.pathname)

    if (!token) {
      setMessage('Linkul nu conține un cod de acces. Cere familiei un link privat nou.')
      return
    }

    const controller = new AbortController()
    void fetch('/api/utilities/access', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token }),
      credentials: 'same-origin',
      cache: 'no-store',
      signal: controller.signal,
    }).then(async (response) => {
      const result = await response.json().catch(() => null) as { error?: string } | null
      if (!response.ok) throw new Error(result?.error || 'Nu am putut verifica linkul privat.')
      window.location.replace('/utilities')
    }).catch((error: unknown) => {
      if (controller.signal.aborted) return
      setMessage(error instanceof Error ? error.message : 'Nu am putut verifica linkul privat.')
    })

    return () => controller.abort()
  }, [])

  return (
    <main className="auth-page">
      <section className="auth-card" aria-live="polite">
        <div className="auth-brand">
          <div className="brand">
            <div className="brand-mark" aria-hidden="true">◇</div>
            <span>casa<strong>smart</strong></span>
          </div>
        </div>
        <div className="auth-intro">
          <p className="eyebrow">Acces privat pentru familie</p>
          <h1>Utilități CasaSmart</h1>
          <p>{message}</p>
        </div>
        <p className="auth-footnote">Linkul este privat. Distribuie-l numai membrilor familiei.</p>
      </section>
    </main>
  )
}
