import test from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { extractReceivedInvoice } from '../lib/received-invoice.ts'

const require = createRequire(import.meta.url)
const pdfjsRequire = createRequire(require.resolve('pdfjs-dist/legacy/build/pdf.mjs'))
const { createCanvas } = pdfjsRequire('@napi-rs/canvas')

const emailId = 'c68167d4-a72f-4df7-8fd1-b54f635c3d44'
const pdfUrl = 'https://cdn.resend.app/casasmart-test.pdf'

function textPdf(lines) {
  const content = 'BT /F1 12 Tf 40 750 Td ' + lines.map((line, index) =>
    (index ? '0 -18 Td ' : '') + '(' + line + ') Tj').join(' ') + ' ET'
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
    '<< /Length ' + Buffer.byteLength(content) + ' >>\nstream\n' + content + '\nendstream',
  ]
  let pdf = '%PDF-1.4\n'
  const offsets = [0]
  for (const [index, object] of objects.entries()) {
    offsets.push(Buffer.byteLength(pdf))
    pdf += (index + 1) + ' 0 obj\n' + object + '\nendobj\n'
  }
  const start = Buffer.byteLength(pdf)
  pdf += 'xref\n0 ' + offsets.length + '\n0000000000 65535 f \n'
  for (const offset of offsets.slice(1)) pdf += String(offset).padStart(10, '0') + ' 00000 n \n'
  pdf += 'trailer\n<< /Size ' + offsets.length + ' /Root 1 0 R >>\nstartxref\n' + start + '\n%%EOF'
  return Buffer.from(pdf)
}

function scannedPdf(jpeg) {
  const image = Buffer.from(jpeg)
  const stream = (dictionary, bytes) => Buffer.concat([
    Buffer.from('<< ' + dictionary + ' /Length ' + bytes.length + ' >>\nstream\n'), bytes, Buffer.from('\nendstream'),
  ])
  const objects = [
    Buffer.from('<< /Type /Catalog /Pages 2 0 R >>'),
    Buffer.from('<< /Type /Pages /Kids [3 0 R] /Count 1 >>'),
    Buffer.from('<< /Type /Page /Parent 2 0 R /MediaBox [0 0 1200 600] /Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>'),
    stream('/Type /XObject /Subtype /Image /Width 1200 /Height 600 /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode', image),
    stream('', Buffer.from('q 1200 0 0 600 0 0 cm /Im0 Do Q')),
  ]
  const parts = [Buffer.from('%PDF-1.4\n')], offsets = [0]
  let length = parts[0].length
  for (const [index, object] of objects.entries()) {
    offsets.push(length)
    const part = Buffer.concat([Buffer.from((index + 1) + ' 0 obj\n'), object, Buffer.from('\nendobj\n')])
    parts.push(part); length += part.length
  }
  let xref = 'xref\n0 ' + offsets.length + '\n0000000000 65535 f \n'
  for (const offset of offsets.slice(1)) xref += String(offset).padStart(10, '0') + ' 00000 n \n'
  xref += 'trailer\n<< /Size ' + offsets.length + ' /Root 1 0 R >>\nstartxref\n' + length + '\n%%EOF'
  return Buffer.concat([...parts, Buffer.from(xref)])
}

function mockResend({ text = '', html = '', attachmentUrls = [pdfUrl], pdf = textPdf([
  'Furnizor: Test Energie', 'Total de plata: 123,45 lei', 'Scadenta: 15.01.2027', 'Luna facturii: 2027-01',
]) } = {}) {
  const calls = []
  const fetchImpl = async (input, options = {}) => {
    const url = new URL(String(input))
    calls.push({ url: url.toString(), options })
    if (url.hostname === 'api.resend.com' && url.pathname.endsWith('/' + emailId) && url.search) {
      assert.equal(options.headers.Authorization, 'Bearer test_key')
      return Response.json({ text, html, to: ['bills-test@example.com'], received_for: [] })
    }
    if (url.hostname === 'api.resend.com' && url.pathname.endsWith('/attachments')) {
      return Response.json({ data: attachmentUrls.map(download_url => ({
        content_type: 'application/pdf', size: pdf.length, download_url,
      })) })
    }
    if (url.toString() === pdfUrl) return new Response(pdf, { headers: { 'content-length': String(pdf.length) } })
    throw new Error('Unexpected request ' + url)
  }
  return { fetchImpl, calls }
}

test('extracts amounts and dates from a selectable-text PDF received through Resend', async () => {
  const mock = mockResend()
  const result = await extractReceivedInvoice(emailId, 'test_key', mock.fetchImpl)
  assert.deepEqual(result, {
    recipients: ['bills-test@example.com'], amount: '123.45', dueDate: '2027-01-15', billingPeriod: '2027-01',
  })
  assert.equal(mock.calls.filter(call => call.url === pdfUrl).length, 1)
  assert.ok(mock.calls.every(call => call.options.redirect === 'error'))
})

test('reads a short scanned PDF with local Romanian OCR', async () => {
  const canvas = createCanvas(1200, 600)
  const context = canvas.getContext('2d')
  context.fillStyle = 'white'; context.fillRect(0, 0, 1200, 600)
  context.fillStyle = 'black'; context.font = '44px Arial'
  ;['Furnizor: Test Energie', 'Total de plata: 123,45 lei', 'Scadenta: 15.01.2027', 'Luna facturii: 2027-01']
    .forEach((line, index) => context.fillText(line, 50, 80 + index * 90))
  const mock = mockResend({ text: '', pdf: scannedPdf(canvas.toBuffer('image/jpeg')) })
  const result = await extractReceivedInvoice(emailId, 'test_key', mock.fetchImpl)
  assert.equal(result.amount, '123.45')
  assert.equal(result.dueDate, '2027-01-15')
  assert.equal(result.billingPeriod, '2027-01')
})

test('compares complete email text with the selectable-text PDF', async () => {
  const mock = mockResend({
    text: 'Furnizor: Test Energie\nTotal de plata: 33,20 lei\nScadenta: 02.02.2027\nLuna facturii: 2027-02',
    pdf: textPdf(['Furnizor: Test Energie', 'Total de plata: 33,20 lei', 'Scadenta: 02.02.2027', 'Luna facturii: 2027-02']),
  })
  const result = await extractReceivedInvoice(emailId, 'test_key', mock.fetchImpl)
  assert.equal(result.amount, '33.20')
  assert.equal(result.dueDate, '2027-02-02')
  assert.equal(result.billingPeriod, '2027-02')
  assert.equal(mock.calls.some(call => call.url.endsWith('/attachments')), true)
  assert.equal(mock.calls.some(call => call.url === pdfUrl), true)
})

test('does not trust an attachment URL outside the Resend CDN', async () => {
  const mock = mockResend({ attachmentUrls: ['https://127.0.0.1/private.pdf'] })
  const result = await extractReceivedInvoice(emailId, 'test_key', mock.fetchImpl)
  assert.equal(result.amount, null)
  assert.equal(mock.calls.some(call => call.url.includes('127.0.0.1')), false)
})

test('withholds fields when the message and PDF disagree', async () => {
  const mock = mockResend({
    text: 'Total de plata: 130,00 lei\nScadenta: 15.01.2027\nLuna facturii: 2027-01',
  })
  const result = await extractReceivedInvoice(emailId, 'test_key', mock.fetchImpl)
  assert.equal(result.amount, null)
  assert.equal(result.dueDate, '2027-01-15')
})
