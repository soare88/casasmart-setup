'use server'

import { and, asc, desc, eq, gt } from 'drizzle-orm'
import { headers } from 'next/headers'
import { revalidatePath } from 'next/cache'
import { randomBytes, randomUUID } from 'node:crypto'
import { auth } from '@/lib/auth'
import { db } from '@/lib/db'
import { householdInvites, householdMembers, households, inventoryItems, shoppingItems, user as users } from '@/lib/db/schema'

async function getUser() {
  if (process.env.CASASMART_PUBLIC_ACCESS === 'true') {
    const [householdOwner] = await db
      .select({ id: users.id, name: users.name })
      .from(households)
      .innerJoin(users, eq(households.userId, users.id))
      .orderBy(asc(households.createdAt))
      .limit(1)
    if (householdOwner) return { ...householdOwner, email: '' }

    const [firstUser] = await db.select({ id: users.id, name: users.name }).from(users).orderBy(asc(users.createdAt)).limit(1)
    return firstUser ? { ...firstUser, email: '' } : { id: 'casasmart-public-household', name: 'Casa', email: '' }
  }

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

function cleanName(value: string) {
  const name = String(value ?? '').trim().slice(0, 100)
  if (!name) throw new Error('Introdu un nume pentru produs.')
  return name
}

export async function getDashboardData() {
  const user = await getUser()
  const householdId = await getHouseholdId(user.id, user.name || 'familiei')
  const [household] = await db.select().from(households).where(eq(households.id, householdId)).limit(1)
  const [inventory, shopping, members] = await Promise.all([
    db.select().from(inventoryItems).where(eq(inventoryItems.householdId, householdId)).orderBy(desc(inventoryItems.updatedAt)),
    db.select().from(shoppingItems).where(eq(shoppingItems.householdId, householdId)).orderBy(desc(shoppingItems.createdAt)),
    db.select({ id: householdMembers.id }).from(householdMembers).where(eq(householdMembers.householdId, householdId)),
  ])

  return {
    user: { id: user.id, name: user.name, email: user.email },
    household: { id: householdId, name: household?.name ?? 'Casa familiei', members: members.length },
    inventory: inventory.map((item) => ({ ...item, quantity: Number(item.quantity), minimum: Number(item.minimum) })),
    shopping: shopping.map((item) => ({ ...item, quantity: Number(item.quantity), estimatedPrice: item.estimatedPrice === null ? null : Number(item.estimatedPrice) })),
  }
}

export async function addInventoryItem(input: { name: string; category: string; quantity: number; unit: string; minimum: number; barcode?: string }) {
  const user = await getUser()
  const householdId = await getHouseholdId(user.id, user.name || 'familiei')
  const name = cleanName(input.name)
  const quantity = Number(input.quantity)
  const minimum = Number(input.minimum)
  if (!Number.isFinite(quantity) || quantity < 0 || !Number.isFinite(minimum) || minimum < 0) throw new Error('Cantitatea sau pragul minim nu este valid.')

  await db.insert(inventoryItems).values({
    id: randomUUID(), householdId, userId: user.id, name,
    category: String(input.category || 'Altele').slice(0, 40),
    quantity: String(quantity), unit: String(input.unit || 'buc').slice(0, 16),
    minimum: String(minimum), barcode: input.barcode?.trim().slice(0, 80) || null,
  })
  if (quantity <= minimum) await addShoppingIfMissing(householdId, user.id, name, input.unit || 'buc')
  revalidatePath('/')
}

async function addShoppingIfMissing(householdId: string, userId: string, name: string, unit: string) {
  const [existing] = await db.select({ id: shoppingItems.id }).from(shoppingItems).where(and(
    eq(shoppingItems.householdId, householdId), eq(shoppingItems.name, name), eq(shoppingItems.checked, false),
  )).limit(1)
  if (!existing) await db.insert(shoppingItems).values({ id: randomUUID(), householdId, userId, name, unit: String(unit || 'buc').slice(0, 16) })
}

export async function consumeInventoryItem(id: string, amount = 1) {
  const user = await getUser()
  const householdId = await getHouseholdId(user.id, user.name || 'familiei')
  const [item] = await db.select().from(inventoryItems).where(and(eq(inventoryItems.id, id), eq(inventoryItems.householdId, householdId))).limit(1)
  if (!item) throw new Error('Produsul nu a fost găsit.')
  const quantity = Math.max(0, Number(item.quantity) - Math.max(0.01, Number(amount) || 1))
  await db.update(inventoryItems).set({ quantity: String(quantity), updatedAt: new Date() }).where(and(eq(inventoryItems.id, id), eq(inventoryItems.householdId, householdId)))
  if (quantity <= Number(item.minimum)) await addShoppingIfMissing(householdId, user.id, item.name, item.unit)
  revalidatePath('/')
}

export async function addShoppingItem(input: { name: string; quantity?: number; unit?: string; estimatedPrice?: number | null }) {
  const user = await getUser()
  const householdId = await getHouseholdId(user.id, user.name || 'familiei')
  const name = cleanName(input.name)
  const quantity = Number(input.quantity ?? 1)
  const estimatedPrice = input.estimatedPrice === null || input.estimatedPrice === undefined || input.estimatedPrice === 0 ? null : Number(input.estimatedPrice)
  if (!Number.isFinite(quantity) || quantity <= 0 || (estimatedPrice !== null && (!Number.isFinite(estimatedPrice) || estimatedPrice < 0))) throw new Error('Cantitatea sau prețul nu este valid.')
  await db.insert(shoppingItems).values({ id: randomUUID(), householdId, userId: user.id, name, quantity: String(quantity), unit: String(input.unit || 'buc').slice(0, 16), estimatedPrice: estimatedPrice === null ? null : String(estimatedPrice) })
  revalidatePath('/')
}

export async function toggleShoppingItem(id: string) {
  const user = await getUser()
  const householdId = await getHouseholdId(user.id, user.name || 'familiei')
  const [item] = await db.select().from(shoppingItems).where(and(eq(shoppingItems.id, id), eq(shoppingItems.householdId, householdId))).limit(1)
  if (!item) throw new Error('Produsul nu a fost găsit pe listă.')
  await db.update(shoppingItems).set({ checked: !item.checked }).where(and(eq(shoppingItems.id, id), eq(shoppingItems.householdId, householdId)))
  revalidatePath('/')
}

export async function deleteShoppingItem(id: string) {
  const user = await getUser()
  const householdId = await getHouseholdId(user.id, user.name || 'familiei')
  await db.delete(shoppingItems).where(and(eq(shoppingItems.id, id), eq(shoppingItems.householdId, householdId)))
  revalidatePath('/')
}

export async function deleteInventoryItem(id: string) {
  const user = await getUser()
  const householdId = await getHouseholdId(user.id, user.name || 'familiei')
  await db.delete(inventoryItems).where(and(eq(inventoryItems.id, id), eq(inventoryItems.householdId, householdId)))
  revalidatePath('/')
}

export async function createHouseholdInvite() {
  const user = await getUser()
  const householdId = await getHouseholdId(user.id, user.name || 'familiei')
  const token = randomBytes(24).toString('base64url')
  const expiresAt = new Date(Date.now() + 14 * 24 * 60 * 60 * 1000)
  await db.insert(householdInvites).values({ id: randomUUID(), householdId, userId: user.id, token, expiresAt })
  const origin = process.env.BETTER_AUTH_URL ??
    (process.env.VERCEL_PROJECT_PRODUCTION_URL
      ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
      : process.env.VERCEL_URL
        ? `https://${process.env.VERCEL_URL}`
        : process.env.V0_RUNTIME_URL ?? 'http://localhost:3000')
  return `${origin.replace(/\/$/, '')}/join/${token}`
}

export async function acceptHouseholdInvite(token: string) {
  const user = await getUser()
  const [invite] = await db.select().from(householdInvites).where(and(eq(householdInvites.token, token), gt(householdInvites.expiresAt, new Date()))).limit(1)
  if (!invite) throw new Error('Invitația a expirat sau nu este validă.')
  const [existingMembership] = await db.select({ id: householdMembers.id }).from(householdMembers).where(and(
    eq(householdMembers.householdId, invite.householdId), eq(householdMembers.userId, user.id),
  )).limit(1)
  if (!existingMembership) {
    await db.insert(householdMembers).values({ id: randomUUID(), householdId: invite.householdId, userId: user.id, role: 'member' })
  }
  revalidatePath('/')
}
