'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useState } from 'react'
import { authClient } from '@/lib/auth-client'
import { PasswordInput } from '@/components/password-input'

export function AuthForm({ mode, redirectTo = '/' }: { mode: 'sign-in' | 'sign-up'; redirectTo?: string }) {
  const router = useRouter()
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [remember, setRemember] = useState(true)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const isSignUp = mode === 'sign-up'

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    setLoading(true)
    try {
      const result = isSignUp
        ? await authClient.signUp.email({ name: name.trim(), email: email.trim(), password })
        : await authClient.signIn.email({ email: email.trim(), password, rememberMe: remember })
      if (result.error) {
        setError(isSignUp ? 'Contul nu a putut fi creat. Dacă ai deja cont, autentifică-te sau recuperează parola.' : 'Autentificarea nu a reușit. Verifică e-mailul și parola sau recuperează parola.')
        return
      }
    } catch {
      setError('Serviciul nu este disponibil momentan. Încearcă din nou.')
      return
    } finally { setLoading(false) }
    const safeRedirect = redirectTo.startsWith('/') && !redirectTo.startsWith('//') ? redirectTo : '/'
    router.push(safeRedirect)
    router.refresh()
  }

  return (
    <main className="auth-page">
      <section className="auth-card" aria-labelledby="auth-title">
        <Link className="brand auth-brand" href="/" aria-label="CasaSmart, pagina principală">
          <span className="brand-mark"><span /></span><span>casa<span className="brand-accent">smart</span></span>
        </Link>
        <div className="auth-intro">
          <p className="eyebrow">Gospodăria ta, organizată inteligent</p>
          <h1 id="auth-title">{isSignUp ? 'Începe cu CasaSmart' : 'Bine ai revenit'}</h1>
          <p>{isSignUp ? 'Creează contul familiei și ține totul sub control.' : 'Conectează-te pentru a-ți vedea casa.'}</p>
        </div>
        <form className="auth-form" onSubmit={handleSubmit}>
          {isSignUp && <label>Numele tău<input autoComplete="name" value={name} onChange={(event) => setName(event.target.value)} required minLength={2} maxLength={80} placeholder="ex. Andreea Popescu" /></label>}
          <label>Adresa de e-mail<input type="email" autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} required placeholder="nume@exemplu.ro" /></label>
          <PasswordInput label="Parola" autoComplete={isSignUp ? 'new-password' : 'current-password'} value={password} onChange={setPassword} placeholder="Minimum 8 caractere" />
          {!isSignUp && <label className="remember-session"><input type="checkbox" checked={remember} onChange={event => setRemember(event.target.checked)} /> Păstrează-mă conectat pe acest dispozitiv</label>}
          {error && <p role="alert" className="form-error">{error}</p>}
          <button className="button button-primary auth-submit" type="submit" disabled={loading}>{loading ? 'Se procesează…' : isSignUp ? 'Creează contul' : 'Intră în cont'}</button>
        </form>
        {!isSignUp && <p className="auth-switch"><Link href="/forgot-password">Am uitat parola</Link></p>}
        <p className="auth-switch">{isSignUp ? 'Ai deja un cont?' : 'Nu ai încă un cont?'} <Link href={`${isSignUp ? '/sign-in' : '/sign-up'}${redirectTo !== '/' ? `?next=${encodeURIComponent(redirectTo)}` : ''}`}>{isSignUp ? 'Autentifică-te' : 'Creează unul'}</Link></p>
        <p className="auth-footnote">Datele gospodăriei tale sunt private și accesibile doar membrilor invitați.</p>
      </section>
    </main>
  )
}
