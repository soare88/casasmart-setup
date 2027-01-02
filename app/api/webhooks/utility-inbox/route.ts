import { sql } from 'drizzle-orm'
import { randomUUID } from 'node:crypto'
import { db } from '@/lib/db'
import { ensureUtilityInbox } from '@/lib/db/ensure-utility-inbox'
import { invoiceRecipientTokens, unprocessedInvoiceConnections, verifyInvoiceWebhook } from '@/lib/invoice-webhook.mjs'
import { inboundDomain, isInvoiceInboxConfigured } from '@/lib/utility-operators'
import { extractReceivedInvoice, readLimitedBody } from '@/lib/received-invoice'

export const runtime = 'nodejs'
export const maxDuration = 60

export async function POST(request: Request) {
  if (!isInvoiceInboxConfigured()) return Response.json({ error: 'Unavailable' }, { status: 503 })
  let body: string
  try { body = (await readLimitedBody(request, 65536)).toString('utf8') }
  catch { return Response.json({ error: 'Invalid body' }, { status: 413 }) }
  if (!verifyInvoiceWebhook(body, { id: request.headers.get('svix-id'), timestamp: request.headers.get('svix-timestamp'),
    signature: request.headers.get('svix-signature') }, process.env.INVOICE_INBOUND_WEBHOOK_SECRET)) {
    return Response.json({ error: 'Invalid signature' }, { status: 401 })
  }
  let event: { type?: string; data?: { email_id?: string; to?: unknown; received_for?: unknown } }
  try { event = JSON.parse(body) } catch { return Response.json({ error: 'Invalid JSON' }, { status: 400 }) }
  if (event?.type !== 'email.received') return Response.json({ ok: true })
  const emailId = event.data?.email_id
  if (!emailId || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(emailId)) {
    return Response.json({ error: 'Invalid email ID' }, { status: 400 })
  }
  const domain = inboundDomain()
  const tokens = [...invoiceRecipientTokens(event.data?.to, domain), ...invoiceRecipientTokens(event.data?.received_for, domain)]
  if (!tokens.length) return Response.json({ ok: true })
  let stage = 'ensure_inbox'
  try {
    await ensureUtilityInbox()
    stage = 'lookup_connections'
    const matching = await db.execute<{ id: string; token: string }>(sql`SELECT id, token FROM utility_operator_connection
      WHERE active AND token IN (${sql.join(tokens.map(t => sql`${t}`), sql`, `)})`)
    if (!matching.rows.length) return Response.json({ ok: true })
    stage = 'check_duplicates'
    const processed = await db.execute<{ connectionId: string }>(sql`SELECT "connectionId" FROM utility_inbox
      WHERE "emailId" = ${emailId} AND "connectionId" IN (${sql.join(matching.rows.map(row => sql`${row.id}`), sql`, `)})`)
    const pending = unprocessedInvoiceConnections(matching.rows, processed.rows.map(row => row.connectionId))
    if (!pending.length) return Response.json({ ok: true })
    stage = 'fetch_email_and_attachments'
    const invoice = await extractReceivedInvoice(emailId, process.env.RESEND_INBOUND_API_KEY!)
    stage = 'save_invoice_drafts'
    const confirmedTokens = new Set(invoiceRecipientTokens(invoice.recipients, domain))
    for (const connection of pending) {
      if (!confirmedTokens.has(connection.token)) continue
      await db.execute(sql`INSERT INTO utility_inbox (id, "connectionId", "emailId", amount, "dueDate", "billingPeriod")
        SELECT ${randomUUID()}, id, ${emailId}, ${invoice.amount}, ${invoice.dueDate}, ${invoice.billingPeriod}
        FROM utility_operator_connection WHERE id = ${connection.id} AND active
        ON CONFLICT ("connectionId", "emailId") DO NOTHING`)
    }
    return Response.json({ ok: true })
  } catch {
    console.error('utility_invoice_webhook_processing_failed', { stage })
    return Response.json({ error: 'Processing unavailable' }, { status: 503 })
  }
}
