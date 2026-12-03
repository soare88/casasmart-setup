'use client'

import { Download } from 'lucide-react'
import { useEffect, useState } from 'react'

type InstallPromptEvent = Event & { prompt: () => Promise<void> }
type StandaloneNavigator = Navigator & { standalone?: boolean }

export function InstallAppButton() {
  const [installPrompt, setInstallPrompt] = useState<InstallPromptEvent | null>(null)
  const [isIos, setIsIos] = useState(false)
  const [isInstalled, setIsInstalled] = useState(false)
  const [showIosHelp, setShowIosHelp] = useState(false)

  useEffect(() => {
    const runningStandalone = window.matchMedia('(display-mode: standalone)').matches
      || (navigator as StandaloneNavigator).standalone === true
    setIsInstalled(runningStandalone)
    setIsIos(/iPad|iPhone|iPod/.test(navigator.userAgent))

    function handleBeforeInstall(event: Event) {
      event.preventDefault()
      setInstallPrompt(event as InstallPromptEvent)
    }
    function handleInstalled() {
      setIsInstalled(true)
      setInstallPrompt(null)
    }

    window.addEventListener('beforeinstallprompt', handleBeforeInstall)
    window.addEventListener('appinstalled', handleInstalled)
    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstall)
      window.removeEventListener('appinstalled', handleInstalled)
    }
  }, [])

  if (isInstalled || (!installPrompt && !isIos)) return null

  async function handleInstall() {
    if (!installPrompt) {
      setShowIosHelp((open) => !open)
      return
    }
    await installPrompt.prompt()
    setInstallPrompt(null)
  }

  return (
    <div className="install-app">
      <button className="icon-button" type="button" onClick={handleInstall} aria-label="Instalează aplicația" aria-expanded={installPrompt ? undefined : showIosHelp}>
        <Download size={18} />
      </button>
      {showIosHelp && (
        <p className="toast-message install-help" role="status">
          Apasă butonul Partajare din Safari, apoi „Adaugă pe ecranul principal”.
        </p>
      )}
    </div>
  )
}
