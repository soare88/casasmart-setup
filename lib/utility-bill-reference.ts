import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto'

function referenceKey() {
  const encoded = process.env.UTILITY_BILL_REFERENCE_KEY?.trim()
  if (!encoded) return null
  const key = Buffer.from(encoded, 'base64')
  return key.length === 32 && key.toString('base64') === encoded ? key : null
}

export function isUtilityBillReferenceConfigured() {
  return referenceKey() !== null
}

function associatedData(householdId: string, billId: string) {
  return Buffer.from(JSON.stringify(['casasmart-utility-bill-reference-v1', householdId, billId]))
}

export function encryptUtilityBillReference(value: unknown, householdId: string, billId: string): string | null {
  if (value == null || value === '') return null
  if (typeof value !== 'string') throw new Error('Referința facturii nu este validă.')
  const reference = value.trim()
  if (!reference) return null
  if (reference.length > 120 || /[\u0000-\u001f\u007f]/.test(reference)) {
    throw new Error('Referința facturii trebuie să aibă cel mult 120 de caractere, fără caractere de control.')
  }
  const key = referenceKey()
  if (!key) throw new Error('Stocarea referințelor nu este configurată.')
  const iv = randomBytes(12)
  const cipher = createCipheriv('aes-256-gcm', key, iv)
  cipher.setAAD(associatedData(householdId, billId))
  const ciphertext = Buffer.concat([cipher.update(reference, 'utf8'), cipher.final()])
  return ['v1', iv.toString('base64url'), cipher.getAuthTag().toString('base64url'), ciphertext.toString('base64url')].join('.')
}

export function decryptUtilityBillReference(value: string, householdId: string, billId: string): string {
  const key = referenceKey()
  if (!key) throw new Error('Referința facturii nu este disponibilă.')
  try {
    const parts = value.split('.')
    if (parts.length !== 4 || parts[0] !== 'v1') throw new Error('Invalid reference')
    const iv = Buffer.from(parts[1], 'base64url')
    const tag = Buffer.from(parts[2], 'base64url')
    const ciphertext = Buffer.from(parts[3], 'base64url')
    if (iv.length !== 12 || tag.length !== 16 || !ciphertext.length) throw new Error('Invalid reference')
    const decipher = createDecipheriv('aes-256-gcm', key, iv)
    decipher.setAAD(associatedData(householdId, billId))
    decipher.setAuthTag(tag)
    return Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString('utf8')
  } catch {
    throw new Error('Referința facturii nu este disponibilă.')
  }
}

export function utilityBillReferenceHint(value: string | null, householdId: string, billId: string): string | null {
  if (!value) return null
  try {
    const reference = decryptUtilityBillReference(value, householdId, billId)
    return reference.length > 4 ? '•••• ' + reference.slice(-4) : '••••'
  } catch {
    return 'Referință indisponibilă'
  }
}
