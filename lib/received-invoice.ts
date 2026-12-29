import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createCanvas } from '@napi-rs/canvas'
import { parseUtilityBillText } from '@/lib/utility-bill-text.mjs'

export async function readLimitedBody(response: Pick<Response, 'headers' | 'body'>, max: number) {
  const length = Number(response.headers.get('content-length') ?? 0)
  if (length > max) throw new Error('Body too large')
  const reader = response.body?.getReader()
  if (!reader) return Buffer.alloc(0)
  const chunks: Buffer[] = []
  let total = 0
  try {
    while (true) {
      const { done, value } = await reader.read()
      if (done) break
      total += value.byteLength
      if (total > max) throw new Error('Body too large')
      chunks.push(Buffer.from(value))
    }
    return Buffer.concat(chunks)
  } finally { await reader.cancel().catch(() => {}) }
}

function htmlToText(html: string) {
  return html.replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1>/gi, '')
    .replace(/<\/(?:p|div|tr|li|h[1-6])>|<br\s*\/?>/gi, '\n')
    .replace(/<[^>]*>/g, ' ').replace(/&nbsp;/gi, ' ').replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<').replace(/&gt;/gi, '>')
}

async function pdfText(data: Uint8Array) {
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs')
  const task = pdfjs.getDocument({ data: new Uint8Array(data), useSystemFonts: false })
  try {
    const pdf = await task.promise
    const lines: string[] = []
    for (let i = 1; i <= Math.min(pdf.numPages, 4); i++) {
      const page = await pdf.getPage(i)
      const content = await page.getTextContent()
      lines.push(content.items.map(item => 'str' in item ? item.str + (item.hasEOL ? '\n' : ' ') : '').join(''))
    }
    return lines.join('\n').slice(0, 20000)
  } finally { await task.destroy() }
}

async function scannedPdfText(data: Uint8Array) {
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs')
  const { createWorker } = await import('tesseract.js')
  const langPath = join(process.cwd(), 'node_modules', '@tesseract.js-data', 'ron', '4.0.0_best_int')
  const cachePath = await mkdtemp(join(tmpdir(), 'casasmart-invoice-ocr-'))
  const task = pdfjs.getDocument({ data: new Uint8Array(data), useSystemFonts: false })
  let worker: Awaited<ReturnType<typeof createWorker>> | undefined
  try {
    const pdf = await task.promise
    if (pdf.numPages > 3) return ''
    worker = await createWorker('ron', 1, { langPath, gzip: true, cachePath, cacheMethod: 'write', logger: () => {} })
    const pages: string[] = []
    for (let number = 1; number <= pdf.numPages; number++) {
      const page = await pdf.getPage(number)
      const initial = page.getViewport({ scale: 1.5 })
      const scale = Math.min(1.5, 1800 / Math.max(initial.width, initial.height))
      const viewport = page.getViewport({ scale })
      const canvas = createCanvas(Math.max(1, Math.ceil(viewport.width)), Math.max(1, Math.ceil(viewport.height)))
      try {
        const context = canvas.getContext('2d')
        await page.render({ canvas: canvas as unknown as HTMLCanvasElement,
          canvasContext: context as unknown as CanvasRenderingContext2D, viewport }).promise
        const result = await worker.recognize(canvas.toBuffer('image/png'))
        pages.push(result.data.confidence >= 60 ? result.data.text : '')
      } finally {
        page.cleanup()
      }
    }
    return pages.join('\n').slice(0, 20000)
  } finally {
    await worker?.terminate()
    await task.destroy()
    await rm(cachePath, { recursive: true, force: true })
  }
}

export async function extractReceivedInvoice(emailId: string, apiKey: string, fetchImpl: typeof fetch = fetch) {
  const headers = { Authorization: 'Bearer ' + apiKey }
  async function get(path: string) {
    const response = await fetchImpl('https://api.resend.com/emails/receiving/' + emailId + path, {
      headers, cache: 'no-store', signal: AbortSignal.timeout(15000), redirect: 'error',
    })
    if (!response.ok) throw new Error('Receiving API unavailable')
    return JSON.parse((await readLimitedBody(response, 2 * 1024 * 1024)).toString('utf8'))
  }
  const email = await get('?html_format=cid')
  const text = typeof email.text === 'string' && email.text.trim() ? email.text
    : typeof email.html === 'string' ? htmlToText(email.html) : ''
  const candidates = [parseUtilityBillText(text.slice(0, 20000))]
  // Compare selectable-text PDFs with email text even when the email already
  // contains all fields. Conflicting sources must remain a manual-review draft.
  const list = await get('/attachments')
  const pdfs = Array.isArray(list.data) ? list.data.filter((a: { content_type?: string; size?: number }) =>
    a.content_type?.toLowerCase() === 'application/pdf' && typeof a.size === 'number' && a.size <= 4 * 1024 * 1024).slice(0, 2) : []
  let ocrAttempted = false
  for (const attachment of pdfs) {
    let url: URL
    try { url = new URL(attachment.download_url) } catch { continue }
    if (url.protocol !== 'https:' || url.hostname !== 'cdn.resend.app' || url.username || url.password || url.port) continue
    const response = await fetchImpl(url, { signal: AbortSignal.timeout(15000), redirect: 'error' })
    if (!response.ok) throw new Error('Attachment unavailable')
    const data = await readLimitedBody(response, 4 * 1024 * 1024)
    try {
      const parsed = parseUtilityBillText(await pdfText(data))
      candidates.push(parsed)
      if (!ocrAttempted && !(parsed.amount && parsed.dueDate && parsed.billingPeriod)) {
        ocrAttempted = true
        candidates.push(parseUtilityBillText(await scannedPdfText(data)))
      }
    } catch { /* Unsupported scans and PDFs remain available for manual review. */ }
  }
  function single(key: 'amount' | 'dueDate' | 'billingPeriod') {
    const values = [...new Set(candidates.map(c => c[key]).filter((v): v is string => !!v))]
    return values.length === 1 ? values[0] : null
  }
  return { recipients: [...(Array.isArray(email.to) ? email.to : []), ...(Array.isArray(email.received_for) ? email.received_for : [])],
    amount: single('amount'), dueDate: single('dueDate'), billingPeriod: single('billingPeriod') }
}
