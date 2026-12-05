import { desc, eq } from 'drizzle-orm'
import { headers } from 'next/headers'
import { randomUUID } from 'node:crypto'
import { auth } from '@/lib/auth'
import { db } from '@/lib/db'
import { householdMembers, households } from '@/lib/db/schema'

export async function getUser() {
  const session = await auth.api.getSession({ headers: await headers() })
  if (!session?.user) throw new Error('Sesiunea a expirat. Autentifică-te din nou.')
  return session.user
}

async function getHouseholdId(userId: string, displayName: string) {
  const [membership] = await db
    .select({ householdId: householdMembers.householdId })
    .from(householdMembers)
    .where(eq(householdMembers.userId, userId))
    .orderBy(desc(householdMembers.joinedAt))
    .limit(1)

  if (membership) return membership.householdId

  const id = randomUUID()
  await db.insert(households).values({ id, userId, name: `Casa ${displayName}` })
  await db.insert(householdMembers).values({ id: randomUUID(), householdId: id, userId, role: 'owner' })
  return id
}

export async function getCurrentHousehold() {
  const user = await getUser()
  const householdId = await getHouseholdId(user.id, user.name || 'familiei')
  return { user, householdId }
}
