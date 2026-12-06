'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useState } from 'react'
import { PasswordInput } from '@/components/password-input'
import { authClient } from '@/lib/auth-client'

export function ResetPasswordForm({ token, invalidLink = false }: { token: string; invalidLink?: boolean }) {
  const router = useRouter()
  const [password, setPassword] = useState('')
  const [confirmation, setConfirmation] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const [done, setDone] = useState(false)
  const unusableLink = invalidLink || !token

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')

    if (password !== confirmation) {
      setError('Parolele nu coincid.')
      return
    }

    setLoading(true)
    try {
      const result = await authClient.resetPassword({ newPassword: password, token })
      if (result.error) {
        setError('Linkul a expirat sau nu mai este valid. Cere un link nou.')
        return
      }
      setDone(true)
      window.setTimeout(() => router.replace('/sign-in'), 1800)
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
          <p className="eyebrow">Securitatea contului</p>
          <h1 id="auth-title">{done ? 'Parola a fost schimbată' : unusableLink ? 'Link invalid sau expirat' : 'Alege o parolă nouă'}</h1>
          <p>{done ? 'Te redirecționăm către autentificare.' : unusableLink ? 'Cere un link nou pentru a reseta parola contului.' : 'Folosește cel puțin 8 caractere.'}</p>
        </div>
        {!done && !unusableLink && (
          <form className="auth-form" onSubmit={handleSubmit}>
            <label>Parola nouă<PasswordInput autoComplete="new-password" value={password} onChange={(event) => setPassword(event.target.value)} required minLength={8} placeholder="Minimum 8 caractere" /></label>
            <label>Confirmă parola<PasswordInput autoComplete="new-password" value={confirmation} onChange={(event) => setConfirmation(event.target.value)} required minLength={8} placeholder="Introdu parola din nou" /></label>
            {error && <p role="alert" className="form-error">{error}</p>}
            <button className="button button-primary auth-submit" type="submit" disabled={loading}>{loading ? 'Se salvează…' : 'Salvează parola nouă'}</button>
          </form>
        )}
        {unusableLink && <p className="auth-switch"><Link href="/forgot-password">Cere un link nou</Link></p>}
        <p className="auth-switch"><Link href="/sign-in">Înapoi la autentificare</Link></p>
        <p className="auth-footnote">După resetare, sesiunile existente vor fi închise.</p>
      </section>
    </main>
  )
}
