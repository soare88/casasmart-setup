'use client'

import { useEffect, useRef, useState } from 'react'

type DetectedBarcode = { rawValue: string }
type BarcodeDetectorInstance = { detect: (source: HTMLVideoElement) => Promise<DetectedBarcode[]> }
type BarcodeDetectorConstructor = new (options: { formats: string[] }) => BarcodeDetectorInstance

const SUPPORTED_FORMATS = ['ean_13', 'ean_8', 'upc_a', 'upc_e', 'code_128']

export function BarcodeScanner({ onDetected, onClose }: { onDetected: (code: string) => void; onClose: () => void }) {
  const videoRef = useRef<HTMLVideoElement>(null)
  const onDetectedRef = useRef(onDetected)
  const [error, setError] = useState('')

  useEffect(() => {
    onDetectedRef.current = onDetected
  })

  useEffect(() => {
    const Detector = (window as unknown as { BarcodeDetector?: BarcodeDetectorConstructor }).BarcodeDetector
    if (!Detector) {
      setError('Scanarea nu este disponibilă pe acest dispozitiv. Introdu codul manual.')
      return
    }

    const detector = new Detector({ formats: SUPPORTED_FORMATS })
    let stream: MediaStream | undefined
    let frame = 0
    let active = true

    async function scanFrame() {
      if (!active || !videoRef.current) return
      const codes = await detector.detect(videoRef.current).catch(() => [])
      if (codes[0]?.rawValue) {
        onDetectedRef.current(codes[0].rawValue)
        return
      }
      frame = requestAnimationFrame(() => { void scanFrame() })
    }

    async function startCamera() {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } })
        if (!active || !videoRef.current) {
          stream.getTracks().forEach((track) => track.stop())
          return
        }
        videoRef.current.srcObject = stream
        await videoRef.current.play()
        frame = requestAnimationFrame(() => { void scanFrame() })
      } catch {
        setError('Nu am acces la cameră. Verifică permisiunile sau introdu codul manual.')
      }
    }

    void startCamera()
    return () => {
      active = false
      cancelAnimationFrame(frame)
      stream?.getTracks().forEach((track) => track.stop())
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
