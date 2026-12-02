'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useState } from 'react'
import { authClient } from '@/lib/auth-client'

const GENERIC_AUTH_ERROR = 'Nu am putut procesa cererea. Verifică datele și încearcă din nou.'

const AUTH_ERROR_MESSAGES: Record<string, string> = {
  USER_ALREADY_EXISTS: 'Există deja un cont cu această adresă de e-mail. Autentifică-te în loc să creezi unul nou.',
  USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL: 'Există deja un cont cu această adresă de e-mail. Autentifică-te în loc să creezi unul nou.',
  PASSWORD_TOO_SHORT: 'Parola trebuie să aibă cel puțin 8 caractere.',
  INVALID_EMAIL: 'Adresa de e-mail nu este validă.',
  INVALID_EMAIL_FORMAT: 'Adresa de e-mail nu este validă.',
  INVALID_EMAIL_OR_PASSWORD: 'E-mailul sau parola sunt incorecte.',
}

type AuthError = { message: string; suggestSignIn: boolean }

export function AuthForm({ mode, redirectTo = '/' }: { mode: 'sign-in' | 'sign-up'; redirectTo?: string }) {
  const router = useRouter()
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<AuthError | null>(null)
  const [loading, setLoading] = useState(false)
  const isSignUp = mode === 'sign-up'

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError(null)
    setLoading(true)
    const result = isSignUp
      ? await authClient.signUp.email({ name: name.trim(), email: email.trim(), password })
      : await authClient.signIn.email({ email: email.trim(), password })
    setLoading(false)
    if (result.error) {
      const code = result.error.code ?? ''
      setError({
        message: AUTH_ERROR_MESSAGES[code] ?? GENERIC_AUTH_ERROR,
        suggestSignIn: code.startsWith('USER_ALREADY_EXISTS'),
      })
      return
    }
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
          <label>Parola<input type="password" autoComplete={isSignUp ? 'new-password' : 'current-password'} value={password} onChange={(event) => setPassword(event.target.value)} required minLength={8} placeholder="Minimum 8 caractere" /></label>
          {error && (
            <p role="alert" className="form-error">
              {error.message}
              {error.suggestSignIn && (
                <>
                  {' '}
                  <Link className="font-semibold underline underline-offset-2" href={`/sign-in${redirectTo.startsWith('/join/') ? `?next=${encodeURIComponent(redirectTo)}` : ''}`}>
                    Autentifică-te aici
                  </Link>
                </>
              )}
            </p>
          )}
          <button className="button button-primary auth-submit" type="submit" disabled={loading}>{loading ? 'Se procesează…' : isSignUp ? 'Creează contul' : 'Intră în cont'}</button>
        </form>
        <p className="auth-switch">{isSignUp ? 'Ai deja un cont?' : 'Nu ai încă un cont?'} <Link href={`${isSignUp ? '/sign-in' : '/sign-up'}${redirectTo.startsWith('/join/') ? `?next=${encodeURIComponent(redirectTo)}` : ''}`}>{isSignUp ? 'Autentifică-te' : 'Creează unul'}</Link></p>
        <p className="auth-footnote">Datele gospodăriei tale sunt private și accesibile doar membrilor invitați.</p>
      </section>
    </main>
  )
}
