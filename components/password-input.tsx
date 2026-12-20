'use client'

import { Eye, EyeOff } from 'lucide-react'
import { useId, useState } from 'react'

export function PasswordInput({ label, value, onChange, autoComplete = 'new-password', placeholder }: {
  label: string
  value: string
  onChange: (value: string) => void
  autoComplete?: 'new-password' | 'current-password'
  placeholder?: string
}) {
  const id = useId()
  const [visible, setVisible] = useState(false)
  return <div className="password-field">
    <label htmlFor={id}>{label}</label>
    <div className="password-input-wrap">
      <input id={id} type={visible ? 'text' : 'password'} autoComplete={autoComplete} value={value}
        onChange={event => onChange(event.target.value)} required minLength={8} maxLength={128} placeholder={placeholder} />
      <button type="button" className="password-visibility" aria-label={visible ? 'Ascunde parola' : 'Arată parola'}
        aria-pressed={visible} onClick={() => setVisible(!visible)}>{visible ? <EyeOff size={18} /> : <Eye size={18} />}</button>
    </div>
  </div>
}
