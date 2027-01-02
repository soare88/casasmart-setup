'use client'
import Link from 'next/link'
import { useState } from 'react'
import { authClient } from '@/lib/auth-client'
import { PasswordInput } from '@/components/password-input'

export function RecoveryForm({ mode, token, available = true }: { mode: 'request' | 'reset'; token?: string; available?: boolean }) {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [done, setDone] = useState(false)
  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    if (mode === 'reset' && password !== confirm) { setError('Parolele nu coincid.'); return }
    setBusy(true)
    try {
      const result = mode === 'request'
        ? await authClient.requestPasswordReset({ email: email.trim(), redirectTo: window.location.origin + '/reset-password' })
        : await authClient.resetPassword({ newPassword: password, token: token! })
      if (result.error) {
        setError(mode === 'reset' ? 'Linkul poate fi expirat. Solicită unul nou.' : 'Cererea nu a putut fi procesată. Încearcă din nou.')
        return
      }
      setMessage(mode === 'request' ? 'Dacă există un cont cu această adresă, vei primi un link de resetare. Verifică și Spam.' : 'Parola a fost schimbată. Te poți autentifica.')
      setDone(true)
    } catch {
      setError('A apărut o eroare. Încearcă din nou.')
    } finally { setBusy(false) }
  }
  return <main className="auth-page"><section className="auth-card">
    <Link className="brand auth-brand" href="/"><span className="brand-mark"><span /></span><span>casa<span className="brand-accent">smart</span></span></Link>
    <div className="auth-intro"><h1>{mode === 'request' ? 'Recuperează parola' : 'Setează o parolă nouă'}</h1></div>
    {!available && <div className="field-note" role="status">
      <p>Recuperarea parolei nu este configurată încă. În Vercel → Settings → Environment Variables, adaugă în Production <code>RESEND_API_KEY</code> (cheie Resend cu acces de trimitere) și <code>AUTH_EMAIL_FROM</code>. Pentru test poți folosi <code>onboarding@resend.dev</code>; Resend trimite de la această adresă numai către e-mailul contului tău Resend. Pentru resetarea parolei la alte adrese, verifică un domeniu în Resend și folosește aici o adresă de pe acel domeniu. După salvare, fă redeploy.</p>
      <a href="https://vercel.com/soaresoare88-3085s-projects/casasmart-setup/settings/environment-variables" target="_blank" rel="noreferrer">Deschide variabilele Vercel</a>
    </div>}
    {mode === 'reset' && !token && <p role="alert">Link invalid sau expirat. <Link href="/forgot-password">Solicită un link nou</Link>.</p>}
    {available && (mode === 'request' || token) && !done && <form className="auth-form" onSubmit={submit}>
      {mode === 'request' ? <label>Adresa de e-mail<input type="email" autoComplete="email" required value={email} onChange={e => setEmail(e.target.value)} /></label> : <>
        <PasswordInput label="Parola nouă" value={password} onChange={setPassword} />
        <PasswordInput label="Confirmă parola" value={confirm} onChange={setConfirm} />
      </>}
      {error && <p role="alert" className="form-error">{error}</p>}
      <button className="button button-primary auth-submit" disabled={busy} type="submit">{busy ? 'Se procesează…' : mode === 'request' ? 'Trimite linkul' : 'Salvează parola'}</button>
    </form>}
    {message && <p role="status">{message}</p>}
    <p className="auth-switch"><Link href="/sign-in?next=%2Futilities">Înapoi la autentificare</Link></p>
  </section></main>
}
