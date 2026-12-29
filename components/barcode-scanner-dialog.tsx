'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { X } from 'lucide-react'

type Detection = { rawValue: string }
type Detector = { detect(source: HTMLVideoElement | ImageBitmap): Promise<Detection[]> }
type DetectorConstructor = {
  new(options?: { formats?: string[] }): Detector
  getSupportedFormats?: () => Promise<string[]>
}
type ScanControls = { stop(): void }
function loadZXing() {
  return import('@zxing/browser').catch(() => {
    throw new Error('Scannerul nu s-a putut încărca. Verifică accesul la internet.')
  })
}

function cameraError(error: unknown) {
  const name = error && typeof error === 'object' && 'name' in error ? String(error.name) : ''
  if (name === 'NotAllowedError' || name === 'SecurityError') {
    return 'Accesul la cameră a fost blocat. Deschide setările de permisiuni de mai jos sau scanează din fotografie.'
  }
  if (name === 'NotFoundError' || name === 'DevicesNotFoundError') return 'Nu am găsit o cameră pe acest dispozitiv.'
  if (name === 'NotReadableError' || name === 'TrackStartError') return 'Camera este folosită de altă aplicație. Închide acea aplicație și încearcă din nou.'
  return error instanceof Error ? error.message : 'Camera nu a putut porni. Poți scana și din fotografie.'
}

function waitForVideoFrames(video: HTMLVideoElement, isCurrent: () => boolean) {
  return new Promise<void>((resolve, reject) => {
    let settled = false
    const cleanup = () => {
      window.clearInterval(interval)
      window.clearTimeout(timeout)
      video.removeEventListener('loadedmetadata', check)
      video.removeEventListener('loadeddata', check)
      video.removeEventListener('playing', check)
    }
    const finish = (error?: Error) => {
      if (settled) return
      settled = true
      cleanup()
      if (error) reject(error)
      else resolve()
    }
    const check = () => {
      if (!isCurrent()) { finish(new Error('Scanarea a fost închisă.')); return }
      if (video.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA && video.videoWidth > 0 && video.videoHeight > 0) finish()
    }
    const interval = window.setInterval(check, 120)
    const timeout = window.setTimeout(() => finish(new Error('Camera s-a deschis, dar nu trimite imagine. Închide alte aplicații care folosesc camera și încearcă din nou.')), 10000)
    video.addEventListener('loadedmetadata', check)
    video.addEventListener('loadeddata', check)
    video.addEventListener('playing', check)
    check()
  })
}

export function BarcodeScannerDialog({ onDetected, onClose }: { onDetected: (value: string) => void; onClose: () => void }) {
  const cameraInputRef = useRef<HTMLInputElement>(null)
  const videoRef = useRef<HTMLVideoElement>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const controlsRef = useRef<ScanControls | null>(null)
  const frameRef = useRef(0)
  const generation = useRef(0)
  const detectedRef = useRef(onDetected)
  detectedRef.current = onDetected
  const [status, setStatus] = useState<'idle' | 'starting' | 'live' | 'reading'>('idle')
  const [error, setError] = useState('')
  const [permissionPanel, setPermissionPanel] = useState(false)
  const [settingsAttempted, setSettingsAttempted] = useState(false)

  const stopCamera = useCallback(() => {
    generation.current += 1
    cancelAnimationFrame(frameRef.current)
    controlsRef.current?.stop()
    controlsRef.current = null
    streamRef.current?.getTracks().forEach((track) => track.stop())
    streamRef.current = null
    if (videoRef.current) videoRef.current.srcObject = null
  }, [])

  useEffect(() => () => stopCamera(), [stopCamera])

  function finish(value: string) {
    stopCamera()
    detectedRef.current(value)
  }

  async function startCamera() {
    stopCamera()
    const token = generation.current
    setError('')
    if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) {
      setError('Accesul video necesită HTTPS și un browser compatibil. Deschide CasaSmart în Chrome sau scanează din fotografie.')
      setStatus('idle')
      return
    }
    setStatus('starting')
    try {
      // Request permission immediately from the user's button press.
      let stream: MediaStream
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' } }, audio: false })
      } catch (cause) {
        const name = cause && typeof cause === 'object' && 'name' in cause ? String(cause.name) : ''
        if (!['OverconstrainedError', 'NotFoundError', 'DevicesNotFoundError'].includes(name)) throw cause
        stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false })
      }
      if (token !== generation.current) {
        stream.getTracks().forEach((track) => track.stop())
        return
      }
      setPermissionPanel(false)
      streamRef.current = stream
      const video = videoRef.current
      if (!video) { stopCamera(); return }
      video.srcObject = stream
      setStatus('live')
      await video.play()
      if (token !== generation.current) return
      await waitForVideoFrames(video, () => token === generation.current)
      if (token !== generation.current) return

      const DetectorClass = (window as Window & { BarcodeDetector?: DetectorConstructor }).BarcodeDetector
      let detector: Detector | null = null
      if (DetectorClass) {
        try {
          const wanted = ['ean_13', 'ean_8', 'upc_a', 'upc_e', 'code_128', 'code_39', 'itf']
          const supported = DetectorClass.getSupportedFormats ? await DetectorClass.getSupportedFormats() : wanted
          const formats = wanted.filter((format) => supported.includes(format))
          if (formats.length) detector = new DetectorClass({ formats })
        } catch { /* Use ZXing if the native detector is unavailable. */ }
      }
      if (token !== generation.current) return
      const startZXing = async () => {
        const zxing = await loadZXing()
        if (token !== generation.current) return
        const controls = await new zxing.BrowserMultiFormatReader().decodeFromStream(stream, video, (result) => {
          if (result && token === generation.current) finish(result.getText())
        })
        if (token !== generation.current) controls.stop()
        else controlsRef.current = controls
      }
      if (!detector) {
        await startZXing()
        return
      }
      const nativeDetector = detector
      const scan = async () => {
        if (token !== generation.current) return
        try {
          if (video.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA) {
            const [result] = await nativeDetector.detect(video)
            if (token !== generation.current) return
            if (result?.rawValue) { finish(result.rawValue); return }
          }
        } catch {
          try { await startZXing() }
          catch (cause) {
            if (token === generation.current) { stopCamera(); setStatus('idle'); setError(cameraError(cause)) }
          }
          return
        }
        if (token === generation.current) frameRef.current = requestAnimationFrame(scan)
      }
      frameRef.current = requestAnimationFrame(scan)
    } catch (cause) {
      if (token === generation.current) {
        stopCamera()
        setStatus('idle')
        setError(cameraError(cause))
        const name = cause && typeof cause === 'object' && 'name' in cause ? String(cause.name) : ''
        if (name === 'NotAllowedError' || name === 'SecurityError') setPermissionPanel(true)
      }
    }
  }

  function openCameraSettings() {
    setSettingsAttempted(true)
    const site = encodeURIComponent(window.location.origin)
    // Browsers may block navigation from a website to Chrome's internal pages.
    try { window.open('chrome://settings/content/siteDetails?site=' + site, '_blank', 'noopener,noreferrer') }
    catch { /* The manual steps remain visible. */ }
  }

  async function readPhoto(file: File) {
    stopCamera()
    const token = generation.current
    setError('')
    setStatus('reading')
    let url = ''
    try {
      let value = ''
      const DetectorClass = (window as Window & { BarcodeDetector?: DetectorConstructor }).BarcodeDetector
      if (DetectorClass && typeof createImageBitmap === 'function') {
        let bitmap: ImageBitmap | null = null
        try {
          bitmap = await createImageBitmap(file)
          const [result] = await new DetectorClass().detect(bitmap)
          value = result?.rawValue ?? ''
        } catch { /* Try ZXing on the same local image. */ }
        finally { bitmap?.close() }
      }
      if (!value) {
        const zxing = await loadZXing()
        if (token !== generation.current) return
        url = URL.createObjectURL(file)
        value = (await new zxing.BrowserMultiFormatReader().decodeFromImageUrl(url)).getText()
      }
      if (token !== generation.current) return
      if (!value) throw new Error('Nu am găsit codul. Fă o fotografie mai clară, cu codul complet în cadru.')
      finish(value)
    } catch (cause) {
      if (token === generation.current) {
        setStatus('idle')
        setError(cause instanceof Error && cause.message.includes('internet') ? cause.message : 'Nu am citit codul din fotografie. Încearcă o imagine mai clară sau introdu codul manual.')
      }
    } finally {
      if (url) URL.revokeObjectURL(url)
    }
  }

  return <div className="modal-backdrop" role="presentation">
    <section className="modal-card scanner-card" role="dialog" aria-modal="true" aria-labelledby="scanner-title">
      <div className="modal-heading">
        <div><h2 id="scanner-title">Scanează codul de bare</h2><p>Folosește camera sau o fotografie a codului.</p></div>
        <button type="button" className="icon-button" onClick={onClose} aria-label="Închide scanarea"><X size={19} /></button>
      </div>
      <video ref={videoRef} className="scanner-video" style={{ display: status === 'live' ? undefined : 'none' }} muted playsInline autoPlay />
      {error && <p className="field-note" role="alert">{error}</p>}
      {status === 'live' && <p className="field-note" role="status">Ține codul în cadru până este recunoscut.</p>}
      {(status === 'starting' || status === 'reading') && <p className="field-note" role="status">{status === 'starting' ? 'Se deschide camera…' : 'Se citește fotografia…'}</p>}
      <div className="modal-form">
        {status !== 'live' && <div><button type="button" className="button button-primary scanner-close" disabled={status !== 'idle'} onClick={() => cameraInputRef.current?.click()}>Deschide camera telefonului</button>
          <input ref={cameraInputRef} type="file" accept="image/*" capture="environment" hidden disabled={status !== 'idle'}
            onChange={(event) => { const file = event.currentTarget.files?.[0]; event.currentTarget.value = ''; if (file) void readPhoto(file) }} />
        </div>}
        {status !== 'live' && <button type="button" className="button button-outline" disabled={status !== 'idle'} onClick={() => void startCamera()}>Scanează video în browser</button>}
        {status !== 'live' && <button type="button" className="button button-outline scanner-close" aria-expanded={permissionPanel}
          aria-controls="camera-permission-settings" onClick={() => setPermissionPanel(!permissionPanel)}>Setări permisiune cameră</button>}
        {permissionPanel && <div id="camera-permission-settings" className="field-note">
          <p>În Chrome, permite camera pentru site-ul <strong>{typeof window !== 'undefined' ? window.location.hostname : 'CasaSmart'}</strong>.</p>
          <button type="button" className="button button-outline scanner-close" onClick={openCameraSettings}>Încearcă deschiderea setărilor Chrome</button>
          <p>{settingsAttempted ? 'Dacă setările nu s-au deschis, ' : 'Dacă browserul nu permite deschiderea directă, '}deschide site-ul în Chrome, apasă pictograma din stânga adresei → Permisiuni → Cameră → Permite.</p>
          <p>Verifică și Android → Setări → Aplicații → Chrome → Permisiuni → Cameră. Revino aici și apasă „Scanează video în browser”.</p>
          <a href="https://support.google.com/chrome/answer/2693767?co=GENIE.Platform%3DAndroid" target="_blank" rel="noreferrer">Ajutor Google pentru permisiunea camerei</a>
        </div>}
        <label className="button button-outline scanner-close">
          Alege din galerie
          <input type="file" accept="image/*" hidden disabled={status === 'reading' || status === 'starting'}
            onChange={(event) => { const file = event.currentTarget.files?.[0]; event.currentTarget.value = ''; if (file) void readPhoto(file) }} />
        </label>
        <button type="button" className="button button-outline scanner-close" onClick={onClose}>Introdu codul manual</button>
      </div>
    </section>
  </div>
}
