'use client'

import Link from 'next/link'
import { useState } from 'react'
import { authClient } from '@/lib/auth-client'
import { PasswordInput } from '@/components/password-input'

export function AccountSecurity({ email }: { email: string }) {
  const [current, setCurrent] = useState('')
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); setError(''); setMessage('')
    if (password !== confirm) { setError('Parolele noi nu coincid.'); return }
    setBusy(true)
    try {
      const result = await authClient.changePassword({ currentPassword: current, newPassword: password, revokeOtherSessions: true })
      if (result.error) { setError('Parola nu a putut fi schimbată. Verifică parola curentă și încearcă din nou.'); return }
      setCurrent(''); setPassword(''); setConfirm('')
      setMessage('Parola a fost schimbată. Celelalte sesiuni au fost închise.')
    } catch { setError('Serviciul nu este disponibil momentan.') }
    finally { setBusy(false) }
  }
  return <main className="auth-page"><section className="auth-card">
    <Link className="brand auth-brand" href="/"><span className="brand-mark"><span /></span><span>casa<span className="brand-accent">smart</span></span></Link>
    <div className="auth-intro"><h1>Securitatea contului</h1><p>{email}</p></div>
    <form className="auth-form" onSubmit={submit}>
      <PasswordInput label="Parola curentă" autoComplete="current-password" value={current} onChange={setCurrent} />
      <PasswordInput label="Parola nouă" value={password} onChange={setPassword} />
      <PasswordInput label="Confirmă parola nouă" value={confirm} onChange={setConfirm} />
      {error && <p className="form-error" role="alert">{error}</p>}
      {message && <p role="status">{message}</p>}
      <button className="button button-primary auth-submit" disabled={busy}>Schimbă parola</button>
    </form>
    <p className="auth-switch"><Link href="/">Înapoi la CasaSmart</Link></p>
    <button className="text-button" type="button" onClick={async () => {
      try { await authClient.signOut(); window.location.assign('/sign-in') }
      catch { setError('Deconectarea nu a reușit.') }
    }}>Deconectează acest dispozitiv</button>
  </section></main>
}
