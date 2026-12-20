import { and, desc, eq } from 'drizzle-orm'
import { getCurrentCasaSmartUser } from '@/lib/current-user'
import { db } from '@/lib/db'
import { ensureInventoryPhotoColumn } from '@/lib/db/ensure-inventory-photo'
import { householdMembers, inventoryItems } from '@/lib/db/schema'

export const dynamic = 'force-dynamic'

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const user = await getCurrentCasaSmartUser()
  if (!user) return new Response('Unauthorized', { status: 401 })
  const userId = user.id

  const [membership] = await db
    .select({ householdId: householdMembers.householdId })
    .from(householdMembers)
    .where(eq(householdMembers.userId, userId))
    .orderBy(desc(householdMembers.joinedAt))
    .limit(1)
  if (!membership) return new Response('Not found', { status: 404 })

  await ensureInventoryPhotoColumn()
  const [item] = await db
    .select({ photo: inventoryItems.photo })
    .from(inventoryItems)
    .where(and(eq(inventoryItems.id, id), eq(inventoryItems.householdId, membership.householdId)))
    .limit(1)
  const match = item?.photo?.match(/^data:image\/jpeg;base64,([A-Za-z0-9+/]+={0,2})$/)
  if (!match) return new Response('Not found', { status: 404 })

  return new Response(Buffer.from(match[1], 'base64'), {
    headers: {
      'Content-Type': 'image/jpeg',
      'Cache-Control': 'private, no-store',
      'X-Content-Type-Options': 'nosniff',
    },
  })
}
