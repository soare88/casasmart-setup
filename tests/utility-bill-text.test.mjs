import assert from 'node:assert/strict'
import test from 'node:test'
import { parseUtilityBillText } from '../lib/utility-bill-text.mjs'

test('identifică doar câmpurile etichetate ale unei facturi românești', () => {
  const text = 'Furnizor: Electrica\nTip utilitate: Energie electrică\nTotal de plată: 1.234,56 lei\nScadență: 28.02.2028\nLuna facturii: 01/2028\nNumăr factură: AB-123'
  assert.deepEqual(parseUtilityBillText(text), {
    provider: 'Electrica', serviceType: 'electricity', amount: '1234.56',
    dueDate: '2028-02-28', billingPeriod: '2028-01', reference: 'AB-123',
  })
})
test('acceptă valori pe linia următoare și date ISO', () => {
  assert.deepEqual(parseUtilityBillText('Furnizor:\nEngie\nTotal de plată:\n35,20 RON\nData scadenței: 2026-12-30'), {
    provider: 'Engie', amount: '35.20', dueDate: '2026-12-30',
  })
})
test('nu alege între valori contradictorii și nu confundă codul de client cu factura', () => {
  assert.deepEqual(parseUtilityBillText('Total de plată: 20,00 lei\nTotal de plată: 30,00 lei\nCod client: 12345\nScadență: 31.02.2026\nFurnizor de energie'), {})
  assert.deepEqual(parseUtilityBillText('Total de plată: 1,234\nPerioada de facturare: 01.11.2026 - 30.11.2026'), {})
  assert.deepEqual(parseUtilityBillText('Furnizor:\nTotal de plată: 20,00 lei\nTip utilitate: constructor'), { amount: '20.00' })
  assert.throws(() => parseUtilityBillText('a'.repeat(20001)))
})
