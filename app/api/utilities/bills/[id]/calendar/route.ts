import { and, desc, eq } from 'drizzle-orm'
import { auth } from '@/lib/auth'
import { db } from '@/lib/db'
import { householdMembers, utilityBills } from '@/lib/db/schema'
import { ensureUtilityBillsTable } from '@/lib/db/ensure-utility-bills'
import { utilityBillCalendar } from '@/lib/utility-calendar.mjs'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const idPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
const privateHeaders = { 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' }

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  const session = await auth.api.getSession({ headers: request.headers })
  if (!session?.user) return new Response('Autentificare necesară.', { status: 401, headers: privateHeaders })
  const { id } = await context.params
  if (!idPattern.test(id)) return new Response('Factura nu a fost găsită.', { status: 404, headers: privateHeaders })
  const [membership] = await db.select({ householdId: householdMembers.householdId }).from(householdMembers)
    .where(eq(householdMembers.userId, session.user.id)).orderBy(desc(householdMembers.joinedAt)).limit(1)
  if (!membership) return new Response('Factura nu a fost găsită.', { status: 404, headers: privateHeaders })
  await ensureUtilityBillsTable()
  const [bill] = await db.select().from(utilityBills)
    .where(and(eq(utilityBills.id, id), eq(utilityBills.householdId, membership.householdId))).limit(1)
  if (!bill) return new Response('Factura nu a fost găsită.', { status: 404, headers: privateHeaders })
  if (bill.paid) return new Response('Factura este deja achitată.', { status: 409, headers: privateHeaders })
  return new Response(utilityBillCalendar(bill), {
    headers: { ...privateHeaders, 'Content-Type': 'text/calendar; charset=utf-8', 'Content-Disposition': 'attachment; filename="casasmart-scadenta.ics"' },
  })
}
