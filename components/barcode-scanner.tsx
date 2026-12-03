'use client'

import { useEffect, useRef, useState } from 'react'

type DetectedBarcode = { rawValue: string }
type BarcodeDetectorInstance = { detect: (source: HTMLVideoElement) => Promise<DetectedBarcode[]> }
type BarcodeDetectorConstructor = new (options: { formats: string[] }) => BarcodeDetectorInstance

const SUPPORTED_FORMATS = ['ean_13', 'ean_8', 'upc_a', 'upc_e', 'code_128']
const CAMERA_CONSTRAINTS: MediaStreamConstraints = { video: { facingMode: 'environment' } }

type StopScanner = () => void

async function startNativeDetection(video: HTMLVideoElement, detector: BarcodeDetectorInstance, onCode: (code: string) => void): Promise<StopScanner> {
  const stream = await navigator.mediaDevices.getUserMedia(CAMERA_CONSTRAINTS)
  video.srcObject = stream
  await video.play()

  let frame = 0
  let stopped = false
  async function scanFrame() {
    if (stopped) return
    const codes = await detector.detect(video).catch(() => [])
    if (codes[0]?.rawValue) {
      onCode(codes[0].rawValue)
      return
    }
    frame = requestAnimationFrame(() => { void scanFrame() })
  }
  frame = requestAnimationFrame(() => { void scanFrame() })

  return () => {
    stopped = true
    cancelAnimationFrame(frame)
    stream.getTracks().forEach((track) => track.stop())
  }
}

// Safari on iPhone has no BarcodeDetector, so the camera is read with a JavaScript barcode decoder instead.
async function startFallbackDetection(video: HTMLVideoElement, onCode: (code: string) => void): Promise<StopScanner> {
  const { BrowserMultiFormatReader } = await import('@zxing/browser')
  const reader = new BrowserMultiFormatReader()
  const controls = await reader.decodeFromConstraints(CAMERA_CONSTRAINTS, video, (result) => {
    if (result) onCode(result.getText())
  })
  return () => controls.stop()
}

function describeCameraError(cause: unknown) {
  if (cause instanceof DOMException && cause.name === 'NotAllowedError') {
    return 'Ai refuzat accesul la cameră. Permite camera din setările telefonului sau ale browserului, apoi încearcă din nou.'
  }
  if (cause instanceof DOMException && cause.name === 'NotFoundError') {
    return 'Nu am găsit o cameră pe acest dispozitiv. Introdu codul manual.'
  }
  return 'Nu am putut porni camera. Verifică permisiunile sau introdu codul manual.'
}

export function BarcodeScanner({ onDetected, onClose }: { onDetected: (code: string) => void; onClose: () => void }) {
  const videoRef = useRef<HTMLVideoElement>(null)
  const onDetectedRef = useRef(onDetected)
  const [error, setError] = useState('')

  useEffect(() => {
    onDetectedRef.current = onDetected
  })

  useEffect(() => {
    const video = videoRef.current
    if (!video) return

    let active = true
    let found = false
    let stopScanner: StopScanner = () => {}

    function handleCode(code: string) {
      if (found) return
      found = true
      onDetectedRef.current(code)
    }

    async function start(videoElement: HTMLVideoElement) {
      const Detector = (window as unknown as { BarcodeDetector?: BarcodeDetectorConstructor }).BarcodeDetector
      try {
        const stop = Detector
          ? await startNativeDetection(videoElement, new Detector({ formats: SUPPORTED_FORMATS }), handleCode)
          : await startFallbackDetection(videoElement, handleCode)
        if (active) stopScanner = stop
        else stop()
      } catch (cause) {
        if (active) setError(describeCameraError(cause))
      }
    }

    void start(video)
    return () => {
      active = false
      stopScanner()
    }
  }, [])

  return (
    <div className="scanner-view">
      <video ref={videoRef} className="scanner-video" playsInline muted aria-label="Previzualizarea camerei pentru scanarea codului de bare" />
      <p className="scanner-message" role={error ? 'alert' : 'status'}>
        {error || 'Îndreaptă camera spre codul de bare al produsului.'}
      </p>
      <button className="button button-outline" type="button" onClick={onClose}>Închide scanerul</button>
    </div>
  )
}
