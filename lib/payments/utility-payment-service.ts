import { and, asc, desc, eq, inArray, isNotNull, isNull, lt, ne, sql } from 'drizzle-orm'
import { createHmac, randomUUID } from 'node:crypto'
import { db } from '@/lib/db'
import { utilityBills, utilityPayments } from '@/lib/db/schema'
import { ensureUtilityPaymentsTable } from '@/lib/db/ensure-utility-payments'
import { decryptUtilityBillReference } from '@/lib/utility-bill-reference'
import { createSmartPayClient, isValidSmartPayIban, type SmartPaySession } from './smartpay.mjs'
import { isPaymentTokenKeyConfigured, openPaymentTokens, sealPaymentTokens } from './payment-secrets.mjs'
import { createPaymentQuote, verifyPaymentQuote } from './payment-quote.mjs'

export class UtilityPaymentError extends Error {}

type Payee = { provider: string; creditorName: string; creditorIban: string }
type State = 'succeeded' | 'failed' | 'cancelled' | 'processing'

function normalized(value: string) {
  return value.trim().toLocaleLowerCase('ro-RO').replace(/\s+/g, ' ')
}

function verifiedPayee(provider: string): Payee | null {
  try {
    const list: unknown = JSON.parse(process.env.SMARTPAY_VERIFIED_PAYEES || '[]')
    if (!Array.isArray(list)) return null
    const matches = list.filter((item): item is Payee => !!item && typeof item === 'object'
      && typeof item.provider === 'string' && normalized(item.provider) === normalized(provider)
      && typeof item.creditorName === 'string' && item.creditorName.trim().length > 0 && item.creditorName.length <= 140
      && typeof item.creditorIban === 'string' && isValidSmartPayIban(item.creditorIban.replace(/\s/g, '').toUpperCase()))
    return matches.length === 1 ? matches[0] : null
  } catch { return null }
}

function paymentEnvironment() {
  return process.env.SMARTPAY_ENV === 'production' ? 'production' : 'sandbox'
}

function configuredClient() {
  if (paymentEnvironment() === 'production' && (process.env.VERCEL_ENV
    ? process.env.VERCEL_ENV !== 'production' : process.env.NODE_ENV !== 'production')) {
    throw new UtilityPaymentError('Plățile reale sunt disponibile doar în mediul de producție.')
  }
  if (paymentEnvironment() === 'sandbox' && (process.env.VERCEL_ENV === 'production'
    || (!process.env.VERCEL_ENV && process.env.NODE_ENV === 'production'))) {
    throw new UtilityPaymentError('Plățile sandbox sunt disponibile doar într-un mediu de test separat.')
  }
  if (!isPaymentTokenKeyConfigured()) throw new UtilityPaymentError('Plata online nu este configurată.')
  try { return createSmartPayClient() } catch { throw new UtilityPaymentError('Plata online nu este configurată.') }
}

export function canStartSmartPay(provider: string, hasReference: boolean) {
  if (!hasReference || process.env.SMARTPAY_CHECKOUT_ENABLED !== 'true' || !verifiedPayee(provider)) return false
  try { configuredClient(); return true } catch { return false }
}

function amountInBani(amount: string) {
  if (!/^\d{1,9}(?:\.\d{1,2})?$/.test(amount)) throw new UtilityPaymentError('Suma facturii nu este validă.')
  const [whole, fraction = ''] = amount.split('.')
  const cents = Number(whole) * 100 + Number(fraction.padEnd(2, '0'))
  if (!Number.isSafeInteger(cents) || cents <= 0 || cents > 100000000) throw new UtilityPaymentError('Suma facturii nu este validă.')
  return cents
}

function quoteDetails(householdId: string, userId: string, bill: typeof utilityBills.$inferSelect, payee: Payee) {
  return [householdId, userId, paymentEnvironment(), process.env.SMARTPAY_CLIENT_ID, bill.id, bill.provider, bill.amount, bill.currency, bill.referenceEncrypted,
    payee.creditorName, payee.creditorIban.replace(/\s/g, '').toUpperCase()]
}

export async function getSmartPayQuote(householdId: string, billId: string, userId: string) {
  if (process.env.SMARTPAY_CHECKOUT_ENABLED !== 'true') throw new UtilityPaymentError('Plata online nu este activată.')
  configuredClient()
  await ensureUtilityPaymentsTable()
  const [bill] = await db.select().from(utilityBills).where(and(eq(utilityBills.id, billId), eq(utilityBills.householdId, householdId))).limit(1)
  const payee = bill && verifiedPayee(bill.provider)
  if (!bill || bill.paid || !payee || !bill.referenceEncrypted || bill.currency !== 'RON') throw new UtilityPaymentError('Factura nu este disponibilă pentru plată.')
  const [active] = await db.select({ id: utilityPayments.id }).from(utilityPayments).where(and(
    eq(utilityPayments.billId, billId), eq(utilityPayments.householdId, householdId),
    inArray(utilityPayments.status, ['pending', 'processing', 'succeeded']),
  )).limit(1)
  if (active) throw new UtilityPaymentError('Factura are deja o plată înregistrată sau în verificare.')
  amountInBani(bill.amount)
  const reference = decryptUtilityBillReference(bill.referenceEncrypted, householdId, billId)
  return {
    provider: bill.provider, amount: bill.amount, currency: bill.currency, mode: paymentEnvironment(),
    creditorName: payee.creditorName, creditorIban: payee.creditorIban.replace(/\s/g, '').toUpperCase(),
    referenceHint: reference.length > 4 ? '•••• ' + reference.slice(-4) : '••••',
    token: createPaymentQuote(quoteDetails(householdId, userId, bill, payee)),
  }
}

export async function beginSmartPay(householdId: string, billId: string, userId: string, quoteToken: string) {
  if (process.env.SMARTPAY_CHECKOUT_ENABLED !== 'true') throw new UtilityPaymentError('Plata online nu este activată.')
  const client = configuredClient()
  await ensureUtilityPaymentsTable()
  const paymentId = randomUUID()
  const scope = { householdId, billId, paymentId }
  const reservation = await db.transaction(async (tx) => {
    const [bill] = await tx.select().from(utilityBills).where(and(eq(utilityBills.id, billId), eq(utilityBills.householdId, householdId))).for('update')
    if (!bill) throw new UtilityPaymentError('Factura nu a fost găsită.')
    if (bill.paid) throw new UtilityPaymentError('Factura este deja achitată.')
    const [active] = await tx.select({ id: utilityPayments.id }).from(utilityPayments).where(and(
      eq(utilityPayments.billId, billId), eq(utilityPayments.householdId, householdId),
      inArray(utilityPayments.status, ['pending', 'processing', 'succeeded']),
    )).limit(1)
    if (active) throw new UtilityPaymentError('Factura are deja o plată înregistrată sau în verificare.')
    const payee = verifiedPayee(bill.provider)
    if (!payee || !bill.referenceEncrypted || bill.currency !== 'RON') throw new UtilityPaymentError('Beneficiarul sau referința facturii nu este disponibilă pentru plată.')
    if (!verifyPaymentQuote(quoteToken, quoteDetails(householdId, userId, bill, payee))) {
      throw new UtilityPaymentError('Datele plății s-au schimbat sau confirmarea a expirat. Verifică factura din nou.')
    }
    const reference = decryptUtilityBillReference(bill.referenceEncrypted, householdId, billId)
    // Serialize attempts for the same invoice even when it was entered twice.
    // Only a keyed digest reaches PostgreSQL's query parameters.
    const lockKey = createHmac('sha256', Buffer.from(process.env.UTILITY_PAYMENT_TOKEN_KEY!, 'base64'))
      .update(JSON.stringify(['casasmart-invoice-lock-v1', householdId, payee.creditorIban.replace(/\s/g, '').toUpperCase(), reference]))
      .digest('hex')
    await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${lockKey}, 0))`)
    const others = await tx.select().from(utilityBills).where(and(
      eq(utilityBills.householdId, householdId), ne(utilityBills.id, billId), isNotNull(utilityBills.referenceEncrypted),
    ))
    const activeBills = await tx.select({ billId: utilityPayments.billId }).from(utilityPayments).where(and(
      eq(utilityPayments.householdId, householdId), eq(utilityPayments.providerKey, 'smartpay-' + paymentEnvironment()),
      inArray(utilityPayments.status, ['pending', 'processing', 'succeeded']),
    ))
    const activeIds = new Set(activeBills.map(row => row.billId))
    for (const other of others) {
      const otherPayee = verifiedPayee(other.provider)
      if ((!other.paid && !activeIds.has(other.id)) || !other.referenceEncrypted || !otherPayee
        || otherPayee.creditorIban.replace(/\s/g, '').toUpperCase() !== payee.creditorIban.replace(/\s/g, '').toUpperCase()) continue
      if (decryptUtilityBillReference(other.referenceEncrypted, householdId, other.id) === reference) {
        throw new UtilityPaymentError('Această referință de factură are deja o plată înregistrată sau în verificare.')
      }
    }
    const cents = amountInBani(bill.amount)
    await tx.insert(utilityPayments).values({
      id: paymentId, householdId, billId, providerKey: 'smartpay-' + paymentEnvironment(), status: 'pending',
      amount: bill.amount, currency: bill.currency, idempotencyKey: randomUUID(),
    })
    return { payee, reference, cents }
  })
  let attempted = false
  try {
    const session = await client.authenticate()
    const sealed = sealPaymentTokens({ token: session.token, refreshToken: session.refreshToken }, scope)
    const [claimed] = await db.update(utilityPayments).set({
      providerReference: session.paymentId, providerSecretEncrypted: sealed, updatedAt: new Date(),
    }).where(and(eq(utilityPayments.id, paymentId), eq(utilityPayments.status, 'pending'), isNull(utilityPayments.providerReference)))
      .returning({ id: utilityPayments.id })
    if (!claimed) throw new Error('Reservation expired')
    attempted = true
    const checkout = await client.initiate(session, {
      creditorName: reservation.payee.creditorName, creditorIban: reservation.payee.creditorIban,
      amountInBani: reservation.cents, currency: 'RON', details: reservation.reference, customerId: userId,
    })
    await db.update(utilityPayments).set({ status: 'processing', updatedAt: new Date() }).where(and(eq(utilityPayments.id, paymentId), eq(utilityPayments.status, 'pending')))
    return checkout
  } catch {
    // An ambiguous initiation must never be retried automatically.
    if (!attempted) {
      await db.update(utilityPayments).set({ status: 'failed', providerSecretEncrypted: null, updatedAt: new Date() }).where(and(eq(utilityPayments.id, paymentId), eq(utilityPayments.status, 'pending')))
    }
    throw new UtilityPaymentError(attempted
      ? 'Rezultatul inițierii este incert. Verifică starea înainte de orice altă plată.'
      : 'Nu am putut iniția plata. Încearcă din nou mai târziu.')
  }
}

export async function checkSmartPay(householdId: string, billId: string, paymentId?: string): Promise<{ state: State; requiresSignature?: boolean; signatureUrl?: string }> {
  const client = configuredClient()
  await ensureUtilityPaymentsTable()
  const [payment] = await db.select().from(utilityPayments).where(and(
    eq(utilityPayments.householdId, householdId), eq(utilityPayments.billId, billId), eq(utilityPayments.providerKey, 'smartpay-' + paymentEnvironment()),
    paymentId ? eq(utilityPayments.id, paymentId) : undefined,
  )).orderBy(desc(utilityPayments.createdAt)).limit(1)
  if (payment && ['succeeded', 'failed', 'cancelled'].includes(payment.status)) return { state: payment.status as State }
  if (!payment || !payment.providerReference || !payment.providerSecretEncrypted) throw new UtilityPaymentError('Plata necesită verificare manuală.')
  const scope = { householdId, billId, paymentId: payment.id }
  const sessionFrom = (sealed: string): SmartPaySession => ({
    paymentId: payment.providerReference!, ...openPaymentTokens(sealed, scope),
  })
  let session = sessionFrom(payment.providerSecretEncrypted)
  let result: Awaited<ReturnType<typeof client.status>>
  try {
    result = await client.status(session)
  } catch {
    try {
      session = await db.transaction(async (tx) => {
        const [locked] = await tx.select().from(utilityPayments).where(eq(utilityPayments.id, payment.id)).for('update')
        if (!locked?.providerSecretEncrypted) throw new Error('Unavailable')
        const current = sessionFrom(locked.providerSecretEncrypted)
        if (locked.providerSecretEncrypted !== payment.providerSecretEncrypted) return current
        const refreshed = await client.refresh(current)
        await tx.update(utilityPayments).set({
          providerSecretEncrypted: sealPaymentTokens({ token: refreshed.token, refreshToken: refreshed.refreshToken }, scope),
          updatedAt: new Date(),
        }).where(eq(utilityPayments.id, payment.id))
        return refreshed
      })
      result = await client.status(session)
    } catch { throw new UtilityPaymentError('Starea plății nu poate fi confirmată acum. Nu repeta plata.') }
  }
  await db.transaction(async (tx) => {
    const [bill] = await tx.select().from(utilityBills).where(and(eq(utilityBills.id, billId), eq(utilityBills.householdId, householdId))).for('update')
    const [locked] = await tx.select().from(utilityPayments).where(eq(utilityPayments.id, payment.id)).for('update')
    if (!bill || !locked || locked.householdId !== householdId || locked.billId !== billId) throw new UtilityPaymentError('Factura nu a fost găsită.')
    if (['succeeded', 'failed', 'cancelled', 'expired', 'refunded'].includes(locked.status)) return
    if (locked.amount !== bill.amount || locked.currency !== bill.currency) throw new UtilityPaymentError('Datele facturii necesită verificare.')
    const final = result.state !== 'processing'
    await tx.update(utilityPayments).set({
      status: result.state, updatedAt: new Date(),
      confirmedAt: result.state === 'succeeded' ? new Date() : null,
      ...(final ? { providerSecretEncrypted: null } : {}),
    }).where(eq(utilityPayments.id, payment.id))
    if (result.state === 'succeeded' && paymentEnvironment() === 'production') {
      await tx.update(utilityBills).set({ paid: true, paidAt: new Date(), updatedAt: new Date() }).where(eq(utilityBills.id, billId))
    }
  })
  const [current] = await db.select({ status: utilityPayments.status }).from(utilityPayments).where(eq(utilityPayments.id, payment.id)).limit(1)
  const state = current.status === 'succeeded' || current.status === 'failed' || current.status === 'cancelled' ? current.status : 'processing'
  return { state, ...(state === 'processing' && result.requiresSignature ? { requiresSignature: true, signatureUrl: result.signatureUrl } : {}) }
}

/** Reconcile existing payments only. This never initiates a payment. */
export async function reconcileSmartPayBatch() {
  configuredClient()
  await ensureUtilityPaymentsTable()
  const providerKey = 'smartpay-' + paymentEnvironment()
  const now = new Date()
  // No provider reference means initiation cannot have happened. The checkout
  // path must claim the pending row before it can call the provider.
  const abandoned = await db.select({ id: utilityPayments.id }).from(utilityPayments)
    .where(and(eq(utilityPayments.providerKey, providerKey), eq(utilityPayments.status, 'pending'),
      isNull(utilityPayments.providerReference), lt(utilityPayments.createdAt, new Date(now.getTime() - 15 * 60_000))))
    .orderBy(asc(utilityPayments.createdAt)).limit(100)
  const expired = abandoned.length ? await db.update(utilityPayments).set({ status: 'failed', updatedAt: now })
    .where(and(inArray(utilityPayments.id, abandoned.map((row) => row.id)), eq(utilityPayments.status, 'pending'),
      isNull(utilityPayments.providerReference))).returning({ id: utilityPayments.id }) : []
  const candidates = await db.select({
    id: utilityPayments.id, householdId: utilityPayments.householdId, billId: utilityPayments.billId,
  }).from(utilityPayments).where(and(
    eq(utilityPayments.providerKey, providerKey), inArray(utilityPayments.status, ['pending', 'processing']),
    isNotNull(utilityPayments.providerReference), isNotNull(utilityPayments.providerSecretEncrypted),
    lt(utilityPayments.updatedAt, new Date(now.getTime() - 60_000)),
  )).orderBy(asc(utilityPayments.updatedAt)).limit(4)

  const counts = { checked: 0, processing: 0, succeeded: 0, failed: 0, cancelled: 0, errors: 0, expiredReservations: expired.length }
  // Limit concurrent provider requests and rotate unsuccessful candidates to the back.
  for (let i = 0; i < candidates.length; i += 2) {
    await Promise.all(candidates.slice(i, i + 2).map(async (candidate) => {
      try {
        const { state } = await checkSmartPay(candidate.householdId, candidate.billId, candidate.id)
        counts.checked += 1
        counts[state] += 1
      } catch {
        counts.errors += 1
        try {
          await db.update(utilityPayments).set({ updatedAt: new Date() }).where(and(
            eq(utilityPayments.id, candidate.id), inArray(utilityPayments.status, ['pending', 'processing']),
          ))
        } catch { /* The next scheduled run can retry. */ }
      }
    }))
  }
  return counts
}
