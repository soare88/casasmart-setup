'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Check, House, LoaderCircle } from 'lucide-react'
import { acceptHouseholdInvite } from '@/app/actions/casasmart'

export function AcceptInvite({ token }: { token: string }) {
  const router = useRouter()
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  async function join() {
    setLoading(true)
    setError('')
    try {
      await acceptHouseholdInvite(token)
      router.replace('/')
      router.refresh()
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Nu am putut accepta invitația.')
      setLoading(false)
    }
  }

  return <div className="invite-accept"><span className="invite-house-icon"><House size={22} /></span><h1>Alătură-te familiei</h1><p>Vei avea acces la inventarul, lista de cumpărături și facturile gospodăriei.</p>{error && <p className="form-error" role="alert">{error}</p>}<button className="button button-primary" type="button" onClick={join} disabled={loading}>{loading ? <LoaderCircle size={16} className="spin" /> : <Check size={16} />}{loading ? 'Se confirmă…' : 'Acceptă invitația'}</button></div>
}
