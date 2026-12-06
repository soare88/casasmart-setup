'use client'

import Link from 'next/link'
import { useState } from 'react'
import { authClient } from '@/lib/auth-client'

export function ForgotPasswordForm() {
  const [email, setEmail] = useState('')
  const [error, setError] = useState('')
  const [sent, setSent] = useState(false)
  const [loading, setLoading] = useState(false)

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    setLoading(true)

    try {
      const result = await authClient.requestPasswordReset({
        email: email.trim(),
        redirectTo: window.location.origin + '/reset-password',
      })

      if (result.error) {
        setError('Nu am putut procesa cererea. Încearcă din nou mai târziu.')
        return
      }

      setSent(true)
    } catch {
      setError('Nu am putut contacta serviciul. Verifică conexiunea și încearcă din nou.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <main className="auth-page">
      <section className="auth-card" aria-labelledby="auth-title">
        <Link className="brand auth-brand" href="/" aria-label="CasaSmart, pagina principală">
          <span className="brand-mark"><span /></span><span>casa<span className="brand-accent">smart</span></span>
        </Link>
        <div className="auth-intro">
          <p className="eyebrow">Recuperarea contului</p>
          <h1 id="auth-title">{sent ? 'Verifică-ți e-mailul' : 'Resetează parola'}</h1>
          <p>{sent ? 'Dacă există un cont asociat acestei adrese, vei primi un link pentru resetare.' : 'Introdu adresa de e-mail asociată contului.'}</p>
        </div>
        {!sent && (
          <form className="auth-form" onSubmit={handleSubmit}>
            <label>Adresa de e-mail<input type="email" autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} required placeholder="nume@exemplu.ro" /></label>
            {error && <p role="alert" className="form-error">{error}</p>}
            <button className="button button-primary auth-submit" type="submit" disabled={loading}>{loading ? 'Se trimite…' : 'Trimite linkul de resetare'}</button>
          </form>
        )}
        <p className="auth-switch"><Link href="/sign-in">Înapoi la autentificare</Link></p>
        <p className="auth-footnote">Linkul de resetare expiră după o oră.</p>
      </section>
    </main>
  )
}
