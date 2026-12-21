import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'

// A small, selectable-text PDF generated entirely from synthetic data.
function fixturePdf() {
  const content = 'BT /F1 12 Tf 40 750 Td ' + [
    'Furnizor: Test Energie', 'Total de plata: 123,45 lei',
    'Scadenta: 15.01.2027', 'Luna facturii: 2027-01', 'Tip utilitate: electricitate',
  ].map((line, i) => (i ? '0 -18 Td ' : '') + '(' + line + ') Tj').join(' ') + ' ET'
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
    '<< /Length ' + Buffer.byteLength(content) + ' >>\nstream\n' + content + '\nendstream',
  ]
  let pdf = '%PDF-1.4\n'
  const offsets = [0]
  for (const [i, object] of objects.entries()) {
    offsets.push(Buffer.byteLength(pdf))
    pdf += (i + 1) + ' 0 obj\n' + object + '\nendobj\n'
  }
  const start = Buffer.byteLength(pdf)
  pdf += 'xref\n0 ' + offsets.length + '\n0000000000 65535 f \n'
  for (const offset of offsets.slice(1)) pdf += String(offset).padStart(10, '0') + ' 00000 n \n'
  pdf += 'trailer\n<< /Size ' + offsets.length + ' /Root 1 0 R >>\nstartxref\n' + start + '\n%%EOF'
  return Buffer.from(pdf)
}

export async function testUtilityPdf(origin, authCookies) {
  const browser = await chromium.launch({ executablePath: process.env.CASASMART_CHROME_PATH || undefined, headless: true })
  try {
    const context = await browser.newContext()
    await context.addCookies(authCookies.split('; ').map(cookie => {
      const separator = cookie.indexOf('=')
      return { name: cookie.slice(0, separator), value: cookie.slice(separator + 1), url: origin }
    }))
    const page = await context.newPage()
    await page.goto(origin + '/utilities')
    await page.getByText('Completează din factura PDF sau din text').click()
    const input = page.getByLabel('Factura PDF')
    await input.setInputFiles({ name: 'factura.pdf', mimeType: 'application/pdf', buffer: fixturePdf() })
    await page.getByRole('button', { name: 'Completează formularul' }).click({ timeout: 30000 })
    const form = page.locator('#utility-bill-form')
    assert.equal(await form.locator('[name=provider]').inputValue(), 'Test Energie')
    assert.equal(await form.locator('[name=amount]').inputValue(), '123.45')
    assert.equal(await form.locator('[name=dueDate]').inputValue(), '2027-01-15')
    assert.equal(await form.locator('[name=billingPeriod]').inputValue(), '2027-01')
    await input.setInputFiles({ name: 'invalid.pdf', mimeType: 'application/pdf', buffer: Buffer.from('not a PDF') })
    await page.getByText('PDF-ul nu a putut fi citit.', { exact: false }).waitFor()
  } finally { await browser.close() }
}
