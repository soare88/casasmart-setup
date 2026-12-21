// This module is loaded only after the user chooses local OCR.
const MAX_SIDE = 2400

function abortable<T>(operation: Promise<T>, signal: AbortSignal): Promise<T> {
  return new Promise((resolve, reject) => {
    const abort = () => reject(new DOMException('Cancelled', 'AbortError'))
    if (signal.aborted) { abort(); return }
    signal.addEventListener('abort', abort, { once: true })
    operation.then(resolve, reject).finally(() => signal.removeEventListener('abort', abort))
  })
}

function canvasFor(width: number, height: number) {
  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) throw new Error('Dimensiuni invalide')
  const scale = Math.min(1, MAX_SIDE / Math.max(width, height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(width * scale))
  canvas.height = Math.max(1, Math.round(height * scale))
  return canvas
}

async function imageCanvas(file: File) {
  const url = URL.createObjectURL(file)
  try {
    const image = new Image()
    image.src = url
    await image.decode()
    const canvas = canvasFor(image.naturalWidth, image.naturalHeight)
    const context = canvas.getContext('2d')
    if (!context) throw new Error('Canvas indisponibil')
    context.fillStyle = '#fff'
    context.fillRect(0, 0, canvas.width, canvas.height)
    context.drawImage(image, 0, 0, canvas.width, canvas.height)
    return canvas
  } finally { URL.revokeObjectURL(url) }
}

export async function recognizeUtilityBill(file: File, signal: AbortSignal, progress: (value: number) => void) {
  if (file.size > 10 * 1024 * 1024) throw new Error('Fișierul depășește 10 MB.')
  const isPdf = file.name.toLowerCase().endsWith('.pdf')
  if (!isPdf && !['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
    throw new Error('Alege o imagine JPG, PNG sau WebP.')
  }
  const { createWorker } = await import('tesseract.js')
  signal.throwIfAborted()
  let failInitialization: (reason: Error) => void = () => {}
  const initializationError = new Promise<never>((_, reject) => { failInitialization = reject })
  const init = createWorker('ron', 1, {
    workerPath: '/ocr/worker.min.js', corePath: '/ocr/core.js', langPath: '/ocr',
    workerBlobURL: false,
    errorHandler: () => failInitialization(new Error('Motorul OCR nu a putut fi inițializat.')),
    logger: message => { if (message.status === 'recognizing text') progress(message.progress) },
  })
  // An initialization that finishes after cancellation must release its worker.
  void init.then(worker => { if (signal.aborted) void worker.terminate() }, () => {})
  const timeout = setTimeout(() => failInitialization(new Error('Inițializarea OCR a expirat.')), 90000)
  let worker: Awaited<typeof init>
  try { worker = await abortable(Promise.race([init, initializationError]), signal) }
  finally { clearTimeout(timeout) }
  let pdfTask: import('pdfjs-dist').PDFDocumentLoadingTask | undefined
  try {
    const texts: string[] = []
    async function recognize(canvas: HTMLCanvasElement, page: number, count: number) {
      try {
        const result = await abortable(worker.recognize(canvas), signal)
        texts.push(result.data.text)
        progress((page + 1) / count)
      } finally { canvas.width = 0; canvas.height = 0 }
    }
    if (isPdf) {
      const { getDocument, GlobalWorkerOptions } = await import('pdfjs-dist')
      GlobalWorkerOptions.workerSrc = new URL('pdfjs-dist/build/pdf.worker.min.mjs', import.meta.url).toString()
      pdfTask = getDocument({ data: new Uint8Array(await file.arrayBuffer()) })
      const pdf = await abortable(pdfTask.promise, signal)
      if (pdf.numPages > 3) throw new Error('Pentru OCR, folosește un PDF scanat de maximum 3 pagini.')
      for (let n = 1; n <= pdf.numPages; n++) {
        signal.throwIfAborted()
        const page = await pdf.getPage(n)
        const viewport = page.getViewport({ scale: 1.8 })
        const scale = Math.min(1, MAX_SIDE / Math.max(viewport.width, viewport.height))
        const scaled = page.getViewport({ scale: 1.8 * scale })
        const canvas = canvasFor(scaled.width, scaled.height)
        await page.render({ canvas, viewport: scaled }).promise
        await recognize(canvas, n - 1, pdf.numPages)
        page.cleanup()
      }
    } else await recognize(await imageCanvas(file), 0, 1)
    const text = texts.join('\n')
    if (text.length > 20000) throw new Error('Textul este prea lung.')
    return text
  } finally {
    if (pdfTask) await pdfTask.destroy()
    await worker.terminate()
  }
}
