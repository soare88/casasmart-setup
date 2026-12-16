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
type ScanResult = { getText(): string }
type MultiFormatReader = {
  decodeFromStream(stream: MediaStream, video: HTMLVideoElement, callback: (result?: ScanResult) => void): Promise<ScanControls>
  decodeFromImageUrl(url: string): Promise<ScanResult>
}
type ZXingModule = { BrowserMultiFormatReader: new() => MultiFormatReader }

let zxingPromise: Promise<ZXingModule> | null = null

function loadZXing() {
  const browser = window as Window & { ZXingBrowser?: ZXingModule }
  if (browser.ZXingBrowser) return Promise.resolve(browser.ZXingBrowser)
  if (!zxingPromise) {
    zxingPromise = new Promise<ZXingModule>((resolve, reject) => {
      const script = document.createElement('script')
      script.src = 'https://unpkg.com/@zxing/browser@0.2.1'
      script.async = true
      const fail = () => {
        clearTimeout(timeout)
        script.remove()
        zxingPromise = null
        reject(new Error('Scannerul nu s-a putut încărca. Verifică accesul la internet.'))
      }
      const timeout = window.setTimeout(fail, 15000)
      script.onerror = fail
      script.onload = () => {
        clearTimeout(timeout)
        if (browser.ZXingBrowser) resolve(browser.ZXingBrowser)
        else fail()
      }
      document.head.appendChild(script)
    })
  }
  return zxingPromise
}

function cameraError(error: unknown) {
  const name = error && typeof error === 'object' && 'name' in error ? String(error.name) : ''
  if (name === 'NotAllowedError' || name === 'SecurityError') {
    return 'Camera este blocată. Deschide CasaSmart în Chrome, apoi mergi la ⋮ → Setări → Setări pentru site-uri → Cameră și permite casasmart-setup.vercel.app. Verifică și Android → Setări → Aplicații → Chrome → Permisiuni → Cameră. Poți încerca și scanarea din fotografie.'
  }
  if (name === 'NotFoundError' || name === 'DevicesNotFoundError') return 'Nu am găsit o cameră pe acest dispozitiv.'
  if (name === 'NotReadableError' || name === 'TrackStartError') return 'Camera este folosită de altă aplicație. Închide acea aplicație și încearcă din nou.'
  return error instanceof Error ? error.message : 'Camera nu a putut porni. Poți scana și din fotografie.'
}

export function BarcodeScannerDialog({ onDetected, onClose }: { onDetected: (value: string) => void; onClose: () => void }) {
  const videoRef = useRef<HTMLVideoElement>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const controlsRef = useRef<ScanControls | null>(null)
  const frameRef = useRef(0)
  const generation = useRef(0)
  const detectedRef = useRef(onDetected)
  detectedRef.current = onDetected
  const [status, setStatus] = useState<'idle' | 'starting' | 'live' | 'reading'>('idle')
  const [error, setError] = useState('')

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
      const request = navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' } }, audio: false })
      const stream = await request
      if (token !== generation.current) {
        stream.getTracks().forEach((track) => track.stop())
        return
      }
      streamRef.current = stream
      const video = videoRef.current
      if (!video) { stopCamera(); return }
      video.srcObject = stream
      setStatus('live')
      await video.play()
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
      }
    }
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
        {status !== 'live' && <button type="button" className="button button-primary" disabled={status !== 'idle'} onClick={() => void startCamera()}>Activează camera</button>}
        <label className="button button-outline scanner-close">
          Fă o fotografie a codului
          <input type="file" accept="image/*" capture="environment" hidden disabled={status === 'reading' || status === 'starting'}
            onChange={(event) => { const file = event.currentTarget.files?.[0]; event.currentTarget.value = ''; if (file) void readPhoto(file) }} />
        </label>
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
