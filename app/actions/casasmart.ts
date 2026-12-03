'use server'

import { and, desc, eq, gt } from 'drizzle-orm'
import { headers } from 'next/headers'
import { revalidatePath } from 'next/cache'
import { randomBytes, randomUUID } from 'node:crypto'
import { auth } from '@/lib/auth'
import { db } from '@/lib/db'
import {
  householdInvites, householdMembers, households, inventoryItems, shoppingItems, stockEvents,
} from '@/lib/db/schema'

type InventoryInput = {
  name: string
  category: string
  quantity: number
  unit: string
  minimum: number
  barcode?: string
  expiresOn?: string
  storage?: string
  store?: string
}

type ShoppingInput = {
  name: string
  quantity?: number
  unit?: string
  estimatedPrice?: number | null
  category?: string
  store?: string
}

async function getUser() {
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

async function getCurrentHousehold() {
  const user = await getUser()
  const householdId = await getHouseholdId(user.id, user.name || 'familiei')
  return { user, householdId }
}

function cleanName(value: string) {
  const name = String(value ?? '').trim().slice(0, 100)
  if (!name) throw new Error('Introdu un nume pentru produs.')
  return name
}

function cleanText(value: unknown, maxLength: number) {
  const text = String(value ?? '').trim().slice(0, maxLength)
  return text || null
}

function parseQuantity(value: unknown, label: string) {
  const number = Number(value)
  if (!Number.isFinite(number) || number < 0) throw new Error(`${label} nu este valid.`)
  return number
}

function parseExpiry(value: unknown) {
  const text = String(value ?? '').trim()
  if (!text) return null
  const date = new Date(`${text}T23:59:59Z`)
  if (Number.isNaN(date.getTime())) throw new Error('Data expirării nu este validă.')
  return date
}

function inventoryValues(input: InventoryInput) {
  return {
    name: cleanName(input.name),
    category: cleanText(input.category, 40) ?? 'Altele',
    quantity: String(parseQuantity(input.quantity, 'Cantitatea')),
    unit: cleanText(input.unit, 16) ?? 'buc',
    minimum: String(parseQuantity(input.minimum, 'Pragul minim')),
    barcode: cleanText(input.barcode, 80),
    expiresAt: parseExpiry(input.expiresOn),
    storage: cleanText(input.storage, 60),
    store: cleanText(input.store, 60),
  }
}

async function logStockEvent(householdId: string, userId: string, itemId: string | null, itemName: string, delta: number, reason: string) {
  if (delta === 0) return
  await db.insert(stockEvents).values({ id: randomUUID(), householdId, userId, itemId, itemName, delta: String(delta), reason })
}

async function findInventoryByName(householdId: string, name: string) {
  const normalized = name.toLocaleLowerCase('ro-RO')
  const items = await db.select().from(inventoryItems).where(eq(inventoryItems.householdId, householdId))
  return items.find((item) => item.name.toLocaleLowerCase('ro-RO') === normalized) ?? null
}

async function changeInventoryQuantity(householdId: string, userId: string, item: typeof inventoryItems.$inferSelect, delta: number, reason: string) {
  const current = Number(item.quantity)
  const quantity = Math.max(0, current + delta)
  await db.update(inventoryItems).set({ quantity: String(quantity), updatedAt: new Date() })
    .where(and(eq(inventoryItems.id, item.id), eq(inventoryItems.householdId, householdId)))
  await logStockEvent(householdId, userId, item.id, item.name, quantity - current, reason)
}

async function addShoppingIfMissing(householdId: string, userId: string, values: { name: string; unit: string; category?: string | null; store?: string | null }) {
  const [existing] = await db.select({ id: shoppingItems.id }).from(shoppingItems).where(and(
    eq(shoppingItems.householdId, householdId), eq(shoppingItems.name, values.name), eq(shoppingItems.checked, false),
  )).limit(1)
  if (!existing) {
    await db.insert(shoppingItems).values({
      id: randomUUID(), householdId, userId, name: values.name, unit: values.unit,
      category: values.category ?? null, store: values.store ?? null,
    })
  }
}

async function applyPurchaseToInventory(householdId: string, userId: string, item: typeof shoppingItems.$inferSelect, delta: number) {
  const existing = await findInventoryByName(householdId, item.name)
  if (existing) {
    await changeInventoryQuantity(householdId, userId, existing, delta, delta > 0 ? 'Cumpărat' : 'Cumpărătură anulată')
    return
  }
  if (delta < 0) return

  const id = randomUUID()
  const quantity = Number(item.quantity)
  await db.insert(inventoryItems).values({
    id, householdId, userId, name: item.name, category: item.category ?? 'Altele',
    quantity: String(quantity), unit: item.unit, minimum: '1', store: item.store ?? null,
  })
  await logStockEvent(householdId, userId, id, item.name, quantity, 'Cumpărat')
}

export async function getDashboardData() {
  const { user, householdId } = await getCurrentHousehold()
  const [household] = await db.select().from(households).where(eq(households.id, householdId)).limit(1)
  const [inventory, shopping, members, history] = await Promise.all([
    db.select().from(inventoryItems).where(eq(inventoryItems.householdId, householdId)).orderBy(desc(inventoryItems.updatedAt)),
    db.select().from(shoppingItems).where(eq(shoppingItems.householdId, householdId)).orderBy(desc(shoppingItems.createdAt)),
    db.select({ id: householdMembers.id }).from(householdMembers).where(eq(householdMembers.householdId, householdId)),
    db.select().from(stockEvents).where(eq(stockEvents.householdId, householdId)).orderBy(desc(stockEvents.createdAt)).limit(40),
  ])

  return {
    user: { id: user.id, name: user.name, email: user.email },
    household: { id: householdId, name: household?.name ?? 'Casa familiei', members: members.length },
    inventory: inventory.map((item) => ({
      ...item,
      quantity: Number(item.quantity),
      minimum: Number(item.minimum),
      expiresAt: item.expiresAt ? item.expiresAt.toISOString() : null,
    })),
    shopping: shopping.map((item) => ({
      ...item,
      quantity: Number(item.quantity),
      estimatedPrice: item.estimatedPrice === null ? null : Number(item.estimatedPrice),
    })),
    history: history.map((event) => ({ ...event, delta: Number(event.delta) })),
  }
}

export async function addInventoryItem(input: InventoryInput) {
  const { user, householdId } = await getCurrentHousehold()
  const values = inventoryValues(input)
  const id = randomUUID()

  await db.insert(inventoryItems).values({ id, householdId, userId: user.id, ...values })
  await logStockEvent(householdId, user.id, id, values.name, Number(values.quantity), 'Adăugat în inventar')
  if (Number(values.quantity) <= Number(values.minimum)) {
    await addShoppingIfMissing(householdId, user.id, { name: values.name, unit: values.unit, category: values.category, store: values.store })
  }
  revalidatePath('/')
}

export async function updateInventoryItem(id: string, input: InventoryInput) {
  const { user, householdId } = await getCurrentHousehold()
  const [existing] = await db.select().from(inventoryItems)
    .where(and(eq(inventoryItems.id, id), eq(inventoryItems.householdId, householdId))).limit(1)
  if (!existing) throw new Error('Produsul nu a fost găsit.')

  const values = inventoryValues(input)
  await db.update(inventoryItems).set({ ...values, updatedAt: new Date() })
    .where(and(eq(inventoryItems.id, id), eq(inventoryItems.householdId, householdId)))
  await logStockEvent(householdId, user.id, id, values.name, Number(values.quantity) - Number(existing.quantity), 'Corectat manual')
  if (Number(values.quantity) <= Number(values.minimum)) {
    await addShoppingIfMissing(householdId, user.id, { name: values.name, unit: values.unit, category: values.category, store: values.store })
  }
  revalidatePath('/')
}

export async function consumeInventoryItem(id: string, amount = 1) {
  const { user, householdId } = await getCurrentHousehold()
  const [item] = await db.select().from(inventoryItems)
    .where(and(eq(inventoryItems.id, id), eq(inventoryItems.householdId, householdId))).limit(1)
  if (!item) throw new Error('Produsul nu a fost găsit.')

  const used = Math.max(0.01, Number(amount) || 1)
  await changeInventoryQuantity(householdId, user.id, item, -used, 'Consum')
  if (Math.max(0, Number(item.quantity) - used) <= Number(item.minimum)) {
    await addShoppingIfMissing(householdId, user.id, { name: item.name, unit: item.unit, category: item.category, store: item.store })
  }
  revalidatePath('/')
}

export async function addShoppingItem(input: ShoppingInput) {
  const { user, householdId } = await getCurrentHousehold()
  const name = cleanName(input.name)
  const quantity = Number(input.quantity ?? 1)
  const estimatedPrice = input.estimatedPrice === null || input.estimatedPrice === undefined || input.estimatedPrice === 0 ? null : Number(input.estimatedPrice)
  if (!Number.isFinite(quantity) || quantity <= 0 || (estimatedPrice !== null && (!Number.isFinite(estimatedPrice) || estimatedPrice < 0))) {
    throw new Error('Cantitatea sau prețul nu este valid.')
  }

  await db.insert(shoppingItems).values({
    id: randomUUID(), householdId, userId: user.id, name, quantity: String(quantity),
    unit: cleanText(input.unit, 16) ?? 'buc',
    estimatedPrice: estimatedPrice === null ? null : String(estimatedPrice),
    category: cleanText(input.category, 40),
    store: cleanText(input.store, 60),
  })
  revalidatePath('/')
}

export async function toggleShoppingItem(id: string) {
  const { user, householdId } = await getCurrentHousehold()
  const [item] = await db.select().from(shoppingItems)
    .where(and(eq(shoppingItems.id, id), eq(shoppingItems.householdId, householdId))).limit(1)
  if (!item) throw new Error('Produsul nu a fost găsit pe listă.')

  const nowChecked = !item.checked
  await db.update(shoppingItems).set({ checked: nowChecked })
    .where(and(eq(shoppingItems.id, id), eq(shoppingItems.householdId, householdId)))
  const quantity = Number(item.quantity)
  await applyPurchaseToInventory(householdId, user.id, item, nowChecked ? quantity : -quantity)
  revalidatePath('/')
}

export async function deleteShoppingItem(id: string) {
  const { householdId } = await getCurrentHousehold()
  await db.delete(shoppingItems).where(and(eq(shoppingItems.id, id), eq(shoppingItems.householdId, householdId)))
  revalidatePath('/')
}

export async function deleteInventoryItem(id: string) {
  const { householdId } = await getCurrentHousehold()
  await db.delete(inventoryItems).where(and(eq(inventoryItems.id, id), eq(inventoryItems.householdId, householdId)))
  revalidatePath('/')
}

export async function lookupBarcode(barcode: string) {
  await getUser()
  const code = String(barcode ?? '').replace(/\D/g, '').slice(0, 14)
  if (code.length < 8) throw new Error('Codul de bare nu este valid.')

  try {
    const response = await fetch(
      `https://world.openfoodfacts.org/api/v2/product/${code}.json?fields=product_name,brands,image_front_small_url,quantity`,
      { headers: { 'User-Agent': 'CasaSmart/1.0' }, signal: AbortSignal.timeout(8000) },
    )
    if (!response.ok) return null
    const body = (await response.json()) as {
      status?: number
      product?: { product_name?: string; brands?: string; image_front_small_url?: string; quantity?: string }
    }
    if (body.status !== 1 || !body.product?.product_name) return null

    return {
      name: body.product.product_name.trim().slice(0, 100),
      brand: body.product.brands?.split(',')[0]?.trim() || null,
      imageUrl: body.product.image_front_small_url ?? null,
      packageSize: body.product.quantity ?? null,
    }
  } catch {
    return null
  }
}

export async function createHouseholdInvite() {
  const { user, householdId } = await getCurrentHousehold()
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
  const [invite] = await db.select().from(householdInvites)
    .where(and(eq(householdInvites.token, token), gt(householdInvites.expiresAt, new Date()))).limit(1)
  if (!invite) throw new Error('Invitația a expirat sau nu este validă.')
  const [existingMembership] = await db.select({ id: householdMembers.id }).from(householdMembers).where(and(
    eq(householdMembers.householdId, invite.householdId), eq(householdMembers.userId, user.id),
  )).limit(1)
  if (!existingMembership) {
    await db.insert(householdMembers).values({ id: randomUUID(), householdId: invite.householdId, userId: user.id, role: 'member' })
  }
  revalidatePath('/')
}
