import { and, asc, desc, eq } from 'drizzle-orm'
import { headers } from 'next/headers'
import { auth } from '@/lib/auth'
import { db } from '@/lib/db'
import { ensureInventoryPhotoColumn } from '@/lib/db/ensure-inventory-photo'
import { householdMembers, households, inventoryItems, user as users } from '@/lib/db/schema'

export const dynamic = 'force-dynamic'

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  let userId: string

  if (process.env.CASASMART_PUBLIC_ACCESS === 'true') {
    const [owner] = await db
      .select({ id: users.id })
      .from(households)
      .innerJoin(users, eq(households.userId, users.id))
      .orderBy(asc(households.createdAt))
      .limit(1)
    userId = owner?.id ?? 'casasmart-public-household'
  } else {
    const session = await auth.api.getSession({ headers: await headers() })
    if (!session?.user) return new Response('Unauthorized', { status: 401 })
    userId = session.user.id
  }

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
  const match = item?.photo?.match(/^data:image\\/jpeg;base64,([A-Za-z0-9+/]+={0,2})$/)
  if (!match) return new Response('Not found', { status: 404 })

  return new Response(Buffer.from(match[1], 'base64'), {
    headers: {
      'Content-Type': 'image/jpeg',
      'Cache-Control': 'private, max-age=300',
      'X-Content-Type-Options': 'nosniff',
    },
  })
}
