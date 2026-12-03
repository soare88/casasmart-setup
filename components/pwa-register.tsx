'use client'

import { useEffect } from 'react'
import { useRouter } from 'next/navigation'

export function PwaRegister() {
  const router = useRouter()

  useEffect(() => {
    if (!('serviceWorker' in navigator) || process.env.NODE_ENV !== 'production') return
    void navigator.serviceWorker.register('/sw.js', { scope: '/' })
  }, [])

  useEffect(() => {
    function refreshWhenVisible() {
      if (document.visibilityState === 'visible') router.refresh()
    }

    window.addEventListener('online', refreshWhenVisible)
    document.addEventListener('visibilitychange', refreshWhenVisible)
    return () => {
      window.removeEventListener('online', refreshWhenVisible)
      document.removeEventListener('visibilitychange', refreshWhenVisible)
    }
  }, [router])

  return null
}
