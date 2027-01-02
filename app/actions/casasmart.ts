'use server'

import { and, asc, desc, eq, gt, ilike, inArray, or, sql } from 'drizzle-orm'
import { cookies, headers } from 'next/headers'
import { revalidatePath } from 'next/cache'
import { randomBytes, randomUUID } from 'node:crypto'
import { auth } from '@/lib/auth'
import { db } from '@/lib/db'
import { ensureInventoryPhotoColumn } from '@/lib/db/ensure-inventory-photo'
import { ensureUtilityBillsTable } from '@/lib/db/ensure-utility-bills'
import { ensureUtilityPaymentsTable } from '@/lib/db/ensure-utility-payments'
import { encryptUtilityBillReference, isUtilityBillReferenceConfigured, utilityBillReferenceHint } from '@/lib/utility-bill-reference'
import { beginSmartPay, canStartSmartPay, checkSmartPay, getSmartPayQuote, UtilityPaymentError } from '@/lib/payments/utility-payment-service'
import { searchLocalProductSuggestions } from '@/lib/product-name-suggestions'
import { ensureProductCatalogTable } from '@/lib/db/ensure-product-catalog'
import { householdInvites, householdMembers, households, inventoryItems, productCatalog, shoppingItems, utilityBills, utilityPayments } from '@/lib/db/schema'
import { decryptUtilityBillReference } from '@/lib/utility-bill-reference'
import { getCurrentCasaSmartUser } from '@/lib/current-user'
import { guestCookieName, isGuestUserId, readGuestSession } from '@/lib/guest-session.mjs'
import { ensureVehiclesTable } from '@/lib/db/ensure-vehicles'
import { validDateOnly, vehicleFuelTypes } from '@/lib/vehicle-data'
import { ensureUtilityInbox } from '@/lib/db/ensure-utility-inbox'
import { findUtilityOperator, inboundDomain, invoiceInboxConfigurationStatus, isInvoiceInboxConfigured } from '@/lib/utility-operators'
import { normalizeDiscountOffers, type DiscountOfferFeed } from '@/lib/discount-offers'
import { isLocalPaymentDemo } from '@/lib/payments/local-demo.mjs'
import { ensureHouseholdCustomizationTable } from '@/lib/db/ensure-household-customization'
import { setupFinance } from '@/lib/db/finance'
import { accentColors, defaultInventoryCategories, fontScaleOptions, normalizeCustomCategories, normalizeCustomCategory, normalizeFontScale } from '@/lib/household-customization'

type OperatorConnection = { id: string; operatorKey: string; serviceType: string; label: string; token: string; active: boolean }
type InboxDraft = { id: string; connectionId: string; amount: string | null; dueDate: string | null; billingPeriod: string | null; createdAt: Date }

const discountRadiusOptions = [1, 3, 5, 10, 20, 50]

async function ensureDiscountPreferences() {
  await db.transaction(async tx => {
    await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext('casasmart:discount-preferences-schema-v1'))`)
    await tx.execute(sql`CREATE TABLE IF NOT EXISTS household_discount_preferences (
      "householdId" text PRIMARY KEY,
      "homeLatitude" double precision,
      "homeLongitude" double precision,
      "radiusKm" integer NOT NULL DEFAULT 5,
      "updatedAt" timestamp NOT NULL DEFAULT NOW()
    )`)
  })
}

async function readDiscountPreferences(householdId: string) {
  await ensureDiscountPreferences()
  const result = await db.execute<{ homeLatitude: number | null; homeLongitude: number | null; radiusKm: number }>(sql`SELECT "homeLatitude", "homeLongitude", "radiusKm"
    FROM household_discount_preferences WHERE "householdId" = ${householdId} LIMIT 1`)
  const preference = result.rows[0]
  return {
    latitude: preference?.homeLatitude ?? null,
    longitude: preference?.homeLongitude ?? null,
    radiusKm: discountRadiusOptions.includes(Number(preference?.radiusKm)) ? Number(preference?.radiusKm) : 5,
  }
}

export async function getDiscountOffers(): Promise<DiscountOfferFeed> {
  const user = await getUser()
  const householdId = await getHouseholdId(user.id, user.name || 'familiei')
  const preference = await readDiscountPreferences(householdId)
  const hasHomeLocation = preference.latitude !== null && preference.longitude !== null
  const defaults = { radiusKm: preference.radiusKm, hasHomeLocation }
  if (!hasHomeLocation) return { ...defaults, offers: [], status: 'needs-location', updatedAt: null }
  const feedUrl = process.env.CASASMART_OFFERS_FEED_URL?.trim()
  if (!feedUrl) return { ...defaults, offers: [], status: 'unconfigured', updatedAt: null }

  try {
    const parsedUrl = new URL(feedUrl)
    if (parsedUrl.protocol !== 'https:') return { ...defaults, offers: [], status: 'unavailable', updatedAt: null }
    parsedUrl.searchParams.set('lat', String(preference.latitude))
    parsedUrl.searchParams.set('lon', String(preference.longitude))
    parsedUrl.searchParams.set('radiusKm', String(preference.radiusKm))
    const response = await fetch(parsedUrl, { cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(6000), headers: { Accept: 'application/json' } })
    if (!response.ok) return { ...defaults, offers: [], status: 'unavailable', updatedAt: null }
    const contentLength = Number(response.headers.get('content-length'))
    if (Number.isFinite(contentLength) && contentLength > 1_000_000) return { ...defaults, offers: [], status: 'unavailable', updatedAt: null }
    const body = await response.text()
    if (body.length > 1_000_000) return { ...defaults, offers: [], status: 'unavailable', updatedAt: null }
    const parsed = JSON.parse(body) as { updatedAt?: unknown }
    const offers = normalizeDiscountOffers(parsed, new Date(), preference.radiusKm)
    const updatedAt = typeof parsed.updatedAt === 'string' && !Number.isNaN(Date.parse(parsed.updatedAt))
      ? new Date(parsed.updatedAt).toISOString()
      : null
    return { ...defaults, offers, status: 'ready', updatedAt }
  } catch {
    return { ...defaults, offers: [], status: 'unavailable', updatedAt: null }
  }
}

export async function saveDiscountHomeLocation(latitude: number, longitude: number) {
  const lat = Number(latitude)
  const lon = Number(longitude)
  if (!Number.isFinite(lat) || lat < -90 || lat > 90 || !Number.isFinite(lon) || lon < -180 || lon > 180) {
    throw new Error('Locația primită nu este validă.')
  }
  const user = await getUser()
  const householdId = await getHouseholdId(user.id, user.name || 'familiei')
  await ensureDiscountPreferences()
  await db.execute(sql`INSERT INTO household_discount_preferences ("householdId", "homeLatitude", "homeLongitude")
    VALUES (${householdId}, ${lat}, ${lon}) ON CONFLICT ("householdId") DO UPDATE SET
    "homeLatitude" = EXCLUDED."homeLatitude", "homeLongitude" = EXCLUDED."homeLongitude", "updatedAt" = NOW()`)
  revalidatePath('/')
}

export async function setDiscountSearchRadius(radiusKm: number) {
  const radius = Number(radiusKm)
  if (!discountRadiusOptions.includes(radius)) throw new Error('Alege una dintre razele disponibile.')
  const user = await getUser()
  const householdId = await getHouseholdId(user.id, user.name || 'familiei')
  await ensureDiscountPreferences()
  await db.execute(sql`INSERT INTO household_discount_preferences ("householdId", "radiusKm") VALUES (${householdId}, ${radius})
    ON CONFLICT ("householdId") DO UPDATE SET "radiusKm" = EXCLUDED."radiusKm", "updatedAt" = NOW()`)
  revalidatePath('/')
}

async function inboxHousehold() {
  const user = await getAuthenticatedUserForUtilities()
  const householdId = await getHouseholdId(user.id, user.name || 'familiei')
  await ensureUtilityInbox()
  return { user, householdId }
}

export async function getUtilityInbox() {
  const { householdId } = await inboxHousehold()
  const connections = await db.execute<OperatorConnection>(sql`SELECT id, "operatorKey", "serviceType", label, token, active
    FROM utility_operator_connection WHERE "householdId" = ${householdId} ORDER BY "createdAt" DESC`)
  const drafts = await db.execute<InboxDraft>(sql`SELECT i.id, i."connectionId", i.amount, i."dueDate", i."billingPeriod", i."createdAt"
    FROM utility_inbox i JOIN utility_operator_connection c ON c.id = i."connectionId"
    WHERE c."householdId" = ${householdId} AND c.active AND i.status = 'pending' ORDER BY i."createdAt" DESC LIMIT 100`)
  const domain = inboundDomain()
  return { configured: isInvoiceInboxConfigured(), configurationStatus: invoiceInboxConfigurationStatus(), connections: connections.rows.filter(c => c.active).map(({ token, ...c }) => ({
    ...c, address: domain ? 'bills-' + token + '@' + domain : '',
  })), drafts: drafts.rows }
}

export async function connectUtilityOperator(operatorKey: string, serviceType: string, label: string) {
  const { householdId } = await inboxHousehold()
  if (!isInvoiceInboxConfigured()) throw new Error('Primirea automată nu este configurată pe server.')
  const operator = findUtilityOperator(operatorKey)
  if (!operator || !(operator.services as readonly string[]).includes(serviceType)) throw new Error('Furnizor sau serviciu invalid.')
  const location = String(label ?? '').trim().slice(0, 80) || 'Acasă'
  await db.execute(sql`INSERT INTO utility_operator_connection (id, "householdId", "operatorKey", "serviceType", label, token)
    VALUES (${randomUUID()}, ${householdId}, ${operatorKey}, ${serviceType}, ${location}, ${randomBytes(32).toString('hex')})`)
  revalidatePath('/utilities')
}

export async function disconnectUtilityOperator(id: string) {
  const { householdId } = await inboxHousehold()
  await db.execute(sql`UPDATE utility_operator_connection SET active = false WHERE id = ${id} AND "householdId" = ${householdId}`)
  revalidatePath('/utilities')
}

export async function dismissUtilityDraft(id: string) {
  const { householdId } = await inboxHousehold()
  await db.execute(sql`UPDATE utility_inbox SET status = 'dismissed' WHERE id = ${id}
    AND "connectionId" IN (SELECT id FROM utility_operator_connection WHERE "householdId" = ${householdId}) AND status = 'pending'`)
  revalidatePath('/utilities')
}

export async function importUtilityDraft(id: string, input: { amount: number; dueDate: string; billingPeriod: string; reference?: string }) {
  const { user, householdId } = await inboxHousehold()
  await ensureUtilityBillsTable()
  await db.transaction(async tx => {
    const result = await tx.execute<{ operatorKey: string; serviceType: string }>(sql`SELECT c."operatorKey", c."serviceType"
      FROM utility_inbox i JOIN utility_operator_connection c ON c.id = i."connectionId"
      WHERE i.id = ${id} AND c."householdId" = ${householdId} AND c.active AND i.status = 'pending' FOR UPDATE OF i`)
    const draft = result.rows[0]
    const operator = draft && findUtilityOperator(draft.operatorKey)
    if (!draft || !operator) throw new Error('Factura nu mai este disponibilă.')
    const values = validateUtilityBill({ provider: operator.name, serviceType: draft.serviceType,
      amount: input.amount, dueDate: input.dueDate, billingPeriod: input.billingPeriod })
    const billId = randomUUID()
    const referenceEncrypted = encryptUtilityBillReference(input.reference, householdId, billId)
    await tx.insert(utilityBills).values({ id: billId, householdId, userId: user.id, ...values, referenceEncrypted, currency: 'RON' })
    await tx.execute(sql`UPDATE utility_inbox SET status = 'imported' WHERE id = ${id}`)
  })
  revalidatePath('/utilities')
}

type VehicleInput = {
  name: string; plate: string; fuel: string; mileage: number
  itpDate: string; rcaDate: string; cascoDate: string; vignetteDate: string
}
type VehicleRow = VehicleInput & { id: string }
type FuelRow = { id: string; vehicleId: string; km: number; litres: string; date: string }

async function vehicleHousehold() {
  const user = await getAuthenticatedUserForUtilities()
  const householdId = await getHouseholdId(user.id, user.name || 'familiei')
  await ensureVehiclesTable()
  return householdId
}

function validateVehicle(input: VehicleInput) {
  const name = String(input.name ?? '').trim().slice(0, 80)
  const plate = String(input.plate ?? '').trim().toUpperCase().slice(0, 20)
  const mileage = Number(input.mileage)
  if (!name || !vehicleFuelTypes.some(f => f === input.fuel)) throw new Error('Completează numele și tipul de combustibil.')
  if (!Number.isInteger(mileage) || mileage < 0 || mileage > 9999999) throw new Error('Kilometraj invalid.')
  const dates = [input.itpDate, input.rcaDate, input.cascoDate, input.vignetteDate].map(v => String(v ?? ''))
  if (dates.some(v => v && !validDateOnly(v))) throw new Error('Una dintre date nu este validă.')
  return { name, plate, mileage, fuel: input.fuel, itpDate: dates[0] || null, rcaDate: dates[1] || null,
    cascoDate: dates[2] || null, vignetteDate: dates[3] || null }
}

import { checkEntry, type Entry } from '@/lib/auto-journal'

export async function addAutoEntry(id: string, e: Entry) {
  const householdId = await vehicleHousehold()
  checkEntry(e, new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Bucharest' }).format(new Date()))
  const result = await db.execute(sql`WITH car AS (
    UPDATE household_vehicle SET mileage = greatest(mileage, ${e.km}), "updatedAt" = now()
    WHERE id = ${id} AND "householdId" = ${householdId} RETURNING id, fuel
  ) INSERT INTO vehicle_journal (id,"vehicleId",kind,date,km,amount,unit,cost,note,"nextKm","nextDate")
    SELECT ${randomUUID()}, id, ${e.kind}, ${e.date}, ${e.km}, ${e.amount},
    CASE WHEN fuel = 'electric' THEN 'kWh' ELSE 'l' END, ${e.cost}, ${e.note.trim()}, ${e.nextKm}, ${e.nextDate}
    FROM car RETURNING id`)
  if (!result.rows.length) throw new Error('Vehicul indisponibil.')
  revalidatePath('/auto')
}

export async function removeAutoEntry(id: string) {
  const householdId = await vehicleHousehold()
  await db.execute(sql`DELETE FROM vehicle_journal j USING household_vehicle v
    WHERE j.id = ${id} AND v.id = j."vehicleId" AND v."householdId" = ${householdId}`)
  revalidatePath('/auto')
}

export async function getHouseholdVehicles() {
  const householdId = await vehicleHousehold()
  const vehicles = await db.execute<VehicleRow>(sql`SELECT id, name, plate, fuel, mileage,
    coalesce("itpDate", '') AS "itpDate", coalesce("rcaDate", '') AS "rcaDate",
    coalesce("cascoDate", '') AS "cascoDate", coalesce("vignetteDate", '') AS "vignetteDate"
    FROM household_vehicle WHERE "householdId" = ${householdId} ORDER BY name`)
  const logs = await db.execute<FuelRow>(sql`SELECT l.id, l."vehicleId", l.km, l.litres, l.date
    FROM vehicle_fuel_log l JOIN household_vehicle v ON v.id = l."vehicleId"
    WHERE v."householdId" = ${householdId} ORDER BY l.date DESC, l."createdAt" DESC LIMIT 200`)
  const totals = await db.execute<{ vehicleId: string; km: string; litres: string }>(sql`SELECT l."vehicleId",
    sum(l.km)::text AS km, sum(l.litres)::text AS litres FROM vehicle_fuel_log l
    JOIN household_vehicle v ON v.id = l."vehicleId" WHERE v."householdId" = ${householdId} GROUP BY l."vehicleId"`)
  const journal = await db.execute<Entry & { id: string; vehicleId: string; unit: string }>(sql`
    SELECT j.id,j."vehicleId",j.kind,j.date,j.km,j.amount::float8 AS amount,j.unit,j.cost::float8 AS cost,
      j.note,j."nextKm",j."nextDate" FROM vehicle_journal j JOIN household_vehicle v ON v.id=j."vehicleId"
    WHERE v."householdId"=${householdId} ORDER BY j.date DESC,j.km DESC,j.created DESC`)
  return { journal: journal.rows, vehicles: vehicles.rows, logs: logs.rows, totals: totals.rows }
}

export async function saveHouseholdVehicle(id: string | null, input: VehicleInput) {
  const householdId = await vehicleHousehold()
  const v = validateVehicle(input)
  if (id) {
    const result = await db.execute(sql`UPDATE household_vehicle SET name = ${v.name}, plate = ${v.plate},
      fuel = ${v.fuel}, mileage = ${v.mileage}, "itpDate" = ${v.itpDate}, "rcaDate" = ${v.rcaDate},
      "cascoDate" = ${v.cascoDate}, "vignetteDate" = ${v.vignetteDate}, "updatedAt" = now()
      WHERE id = ${id} AND "householdId" = ${householdId} AND mileage <= ${v.mileage} RETURNING id`)
    if (!result.rows.length) throw new Error('Vehiculul nu a fost găsit sau kilometrajul introdus este mai mic decât cel salvat. Kilometrajul curent nu poate scădea.')
  } else {
    await db.execute(sql`INSERT INTO household_vehicle
      (id, "householdId", name, plate, fuel, mileage, "itpDate", "rcaDate", "cascoDate", "vignetteDate")
      VALUES (${randomUUID()}, ${householdId}, ${v.name}, ${v.plate}, ${v.fuel}, ${v.mileage},
      ${v.itpDate}, ${v.rcaDate}, ${v.cascoDate}, ${v.vignetteDate})`)
  }
  revalidatePath('/auto')
}

export async function deleteHouseholdVehicle(id: string) {
  const householdId = await vehicleHousehold()
  const result = await db.execute(sql`DELETE FROM household_vehicle WHERE id = ${id} AND "householdId" = ${householdId} RETURNING id`)
  if (!result.rows.length) throw new Error('Vehiculul nu a fost găsit.')
  revalidatePath('/auto')
}

export async function addVehicleFuelLog(vehicleId: string, km: number, litres: number, date: string) {
  const householdId = await vehicleHousehold()
  if (!Number.isInteger(km) || km < 1 || km > 100000 || !Number.isFinite(litres)
    || litres < 0.001 || litres > 10000 || !validDateOnly(date)) throw new Error('Completează distanța, litrii și data corect.')
  const result = await db.execute(sql`INSERT INTO vehicle_fuel_log (id, "vehicleId", km, litres, date)
    SELECT ${randomUUID()}, id, ${km}, ${litres.toFixed(3)}, ${date} FROM household_vehicle
    WHERE id = ${vehicleId} AND "householdId" = ${householdId} RETURNING id`)
  if (!result.rows.length) throw new Error('Vehiculul nu a fost găsit.')
  revalidatePath('/auto')
}

export async function deleteVehicleFuelLog(id: string) {
  const householdId = await vehicleHousehold()
  await db.execute(sql`DELETE FROM vehicle_fuel_log l USING household_vehicle v
    WHERE l.id = ${id} AND v.id = l."vehicleId" AND v."householdId" = ${householdId}`)
  revalidatePath('/auto')
}

async function getAuthenticatedUserForUtilities() {
  const session = await auth.api.getSession({ headers: await headers() })
  if (!session?.user) throw new Error('Autentifică-te pentru a accesa secțiunea Utilități.')
  return session.user
}

async function getUser() {
  const user = await getCurrentCasaSmartUser()
  if (user) return user
  throw new Error('Sesiunea a expirat. Autentifică-te din nou.')
}

async function getHouseholdId(userId: string, displayName: string) {
  await ensureInventoryPhotoColumn()
  if (isGuestUserId(userId)) {
    const id = userId.slice(6)
    await db.transaction(async (tx) => {
      await tx.insert(households).values({ id, userId, name: 'Casa vizitatorului' }).onConflictDoNothing()
      await tx.insert(householdMembers).values({ id: 'guest-member:' + id, householdId: id, userId, role: 'owner' }).onConflictDoNothing()
    })
    return id
  }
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

function isValidDateOnly(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const parsed = new Date(`${value}T00:00:00.000Z`)
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value
}

function isUtilityBillId(value: unknown): value is string {
  return typeof value === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value)
}

function cleanName(value: string) {
  const name = String(value ?? '').trim().slice(0, 100)
  if (!name) throw new Error('Introdu un nume pentru produs.')
  return name
}

async function loadDashboardDataForUser(user: { id: string; name: string; email: string }) {
  const householdId = await getHouseholdId(user.id, user.name || 'familiei')
  await ensureHouseholdCustomizationTable()
  const [household] = await db.select().from(households).where(eq(households.id, householdId)).limit(1)
  const [inventory, shopping, members, householdPreference, userPreference] = await Promise.all([
    db.select({
      id: inventoryItems.id, householdId: inventoryItems.householdId, userId: inventoryItems.userId,
      name: inventoryItems.name, category: inventoryItems.category, quantity: inventoryItems.quantity,
      unit: inventoryItems.unit, minimum: inventoryItems.minimum, barcode: inventoryItems.barcode,
      hasPhoto: sql<boolean>`${inventoryItems.photo} IS NOT NULL`,
      updatedAt: inventoryItems.updatedAt, createdAt: inventoryItems.createdAt,
    }).from(inventoryItems).where(eq(inventoryItems.householdId, householdId)).orderBy(desc(inventoryItems.updatedAt)),
    db.select().from(shoppingItems).where(eq(shoppingItems.householdId, householdId)).orderBy(desc(shoppingItems.createdAt)),
    db.select({ id: householdMembers.id }).from(householdMembers).where(eq(householdMembers.householdId, householdId)),
    db.execute<{ customCategories: unknown }>(sql`SELECT "customCategories" FROM household_customization WHERE "householdId" = ${householdId} LIMIT 1`),
    db.execute<{ accentId: string; fontScale: number }>(sql`SELECT "accentId", "fontScale" FROM user_customization WHERE "userId" = ${user.id} LIMIT 1`),
  ])
  const storedAccent = userPreference.rows[0]?.accentId
  const accentId = accentColors.some(color => color.id === storedAccent) ? storedAccent! : 'forest'
  const fontScale = normalizeFontScale(userPreference.rows[0]?.fontScale)
  const storedCategories = householdPreference.rows[0]?.customCategories
  const customCategories = normalizeCustomCategories(typeof storedCategories === 'string'
    ? JSON.parse(storedCategories) : storedCategories)

  return {
    user: { id: user.id, name: user.name, email: user.email },
    household: { id: householdId, name: household?.name ?? 'Casa familiei', members: members.length },
    inventory: inventory.map((item) => ({ ...item, quantity: Number(item.quantity), minimum: Number(item.minimum) })),
    shopping: shopping.map((item) => ({ ...item, quantity: Number(item.quantity), estimatedPrice: item.estimatedPrice === null ? null : Number(item.estimatedPrice) })),
    customization: { accentId, fontScale, categories: [...defaultInventoryCategories, ...customCategories], customCategories },
  }
}

export async function getDashboardData() {
  return loadDashboardDataForUser(await getUser())
}

export async function getAuthenticatedDashboardData() {
  return loadDashboardDataForUser(await getAuthenticatedUserForUtilities())
}

export async function setUserAccent(accentId: string) {
  const accent = accentColors.find(color => color.id === accentId)
  if (!accent) throw new Error('Alege o culoare din paletă.')
  const user = await getUser()
  const householdId = await getHouseholdId(user.id, user.name || 'familiei')
  await ensureHouseholdCustomizationTable()
  await db.execute(sql`INSERT INTO user_customization ("userId", "accentId") VALUES (${user.id}, ${accent.id})
    ON CONFLICT ("userId") DO UPDATE SET "accentId" = EXCLUDED."accentId", "updatedAt" = NOW()`)
  revalidatePath('/')
}

export async function setUserFontScale(value: number) {
  const scale = Number(value)
  if (!fontScaleOptions.some(option => option.value === scale)) throw new Error('Alege una dintre dimensiunile disponibile.')
  const user = await getUser()
  await ensureHouseholdCustomizationTable()
  await db.execute(sql`INSERT INTO user_customization ("userId", "fontScale") VALUES (${user.id}, ${scale})
    ON CONFLICT ("userId") DO UPDATE SET "fontScale" = EXCLUDED."fontScale", "updatedAt" = NOW()`)
  revalidatePath('/')
}

export async function addHouseholdCategory(rawName: string) {
  const name = normalizeCustomCategory(rawName)
  const user = await getUser()
  const householdId = await getHouseholdId(user.id, user.name || 'familiei')
  await ensureHouseholdCustomizationTable()
  const result = await db.execute<{ customCategories: unknown }>(sql`SELECT "customCategories" FROM household_customization WHERE "householdId" = ${householdId} LIMIT 1`)
  const raw = result.rows[0]?.customCategories
  const current = normalizeCustomCategories(typeof raw === 'string' ? JSON.parse(raw) : raw)
  if (current.length >= 40) throw new Error('Poți avea cel mult 40 de categorii personalizate.')
  if (current.some(item => item.toLocaleLowerCase('ro-RO') === name.toLocaleLowerCase('ro-RO'))) throw new Error('Categoria există deja.')
  const next = [...current, name]
  await db.execute(sql`INSERT INTO household_customization ("householdId", "customCategories") VALUES (${householdId}, ${JSON.stringify(next)}::jsonb)
    ON CONFLICT ("householdId") DO UPDATE SET "customCategories" = EXCLUDED."customCategories", "updatedAt" = NOW()`)
  revalidatePath('/')
}

export async function removeHouseholdCategory(rawName: string) {
  const name = normalizeCustomCategory(rawName)
  const user = await getUser()
  const householdId = await getHouseholdId(user.id, user.name || 'familiei')
  await ensureHouseholdCustomizationTable()
  const result = await db.execute<{ customCategories: unknown }>(sql`SELECT "customCategories" FROM household_customization WHERE "householdId" = ${householdId} LIMIT 1`)
  const raw = result.rows[0]?.customCategories
  const current = normalizeCustomCategories(typeof raw === 'string' ? JSON.parse(raw) : raw)
  const next = current.filter(item => item.toLocaleLowerCase('ro-RO') !== name.toLocaleLowerCase('ro-RO'))
  if (next.length === current.length) throw new Error('Categoria personalizată nu a fost găsită.')
  await db.execute(sql`UPDATE inventory_item SET category = 'Altele' WHERE "householdId" = ${householdId} AND lower(category) = lower(${name})`)
  await db.execute(sql`UPDATE household_customization SET "customCategories" = ${JSON.stringify(next)}::jsonb, "updatedAt" = NOW() WHERE "householdId" = ${householdId}`)
  revalidatePath('/')
}

export async function getUtilityBills() {
  const user = await getAuthenticatedUserForUtilities()
  const householdId = await getHouseholdId(user.id, user.name || 'familiei')
  await ensureUtilityBillsTable()
  await ensureUtilityPaymentsTable()
  const bills = await db.select().from(utilityBills)
    .where(eq(utilityBills.householdId, householdId))
    .orderBy(asc(utilityBills.dueDate), desc(utilityBills.createdAt))
  const payments = await db.select({
    billId: utilityPayments.billId, status: utilityPayments.status, providerKey: utilityPayments.providerKey,
    providerReference: utilityPayments.providerReference, hasToken: sql<boolean>` ${utilityPayments.providerSecretEncrypted} IS NOT NULL`,
  }).from(utilityPayments).where(eq(utilityPayments.householdId, householdId)).orderBy(desc(utilityPayments.createdAt))
  const latestPayments = new Map<string, (typeof payments)[number]>()
  for (const payment of payments) if (!latestPayments.has(payment.billId)) latestPayments.set(payment.billId, payment)
  const localDemo = isLocalPaymentDemo()

  return bills.map((bill) => ({
    paymentStatus: latestPayments.get(bill.id)?.status ?? null,
    paymentMode: latestPayments.get(bill.id)?.providerKey === 'casasmart-local-demo' || localDemo ? 'demo' : latestPayments.get(bill.id)?.providerKey === 'smartpay-sandbox' ? 'sandbox' : process.env.SMARTPAY_ENV === 'production' ? 'production' : 'sandbox',
    canCheckPayment: !!(latestPayments.get(bill.id)?.providerReference && latestPayments.get(bill.id)?.hasToken
      && latestPayments.get(bill.id)?.providerKey === 'smartpay-' + (process.env.SMARTPAY_ENV === 'production' ? 'production' : 'sandbox')),
    canPayOnline: !bill.paid && !['pending', 'processing', 'succeeded'].includes(latestPayments.get(bill.id)?.status ?? '')
      && (localDemo || canStartSmartPay(bill.provider, !!bill.referenceEncrypted)),
    id: bill.id,
    provider: bill.provider,
    serviceType: bill.serviceType,
    amount: Number(bill.amount),
    currency: bill.currency,
    dueDate: bill.dueDate,
    billingPeriod: bill.billingPeriod,
    referenceHint: utilityBillReferenceHint(bill.referenceEncrypted, householdId, bill.id),
    paid: bill.paid,
    paidAt: bill.paidAt?.toISOString() ?? null,
    createdAt: bill.createdAt.toISOString(),
  }))
}

export async function getUtilityBillReferenceAvailability() {
  await getAuthenticatedUserForUtilities()
  return isUtilityBillReferenceConfigured()
}

type UtilityBillInput = { provider: string; serviceType: string; amount: number; dueDate: string; billingPeriod: string; reference?: string }

function validateUtilityBill(input: UtilityBillInput) {
  const provider = String(input.provider ?? '').trim().slice(0, 100)
  const serviceType = String(input.serviceType ?? '')
  const allowedServices = ['electricity', 'gas', 'water', 'internet', 'mobile', 'other']
  const amount = Number(input.amount)
  const dueDate = String(input.dueDate ?? '')
  const billingPeriod = String(input.billingPeriod ?? '')
  if (!provider) throw new Error('Introdu numele furnizorului.')
  if (!allowedServices.includes(serviceType)) throw new Error('Alege un tip valid de utilitate.')
  const cents = Math.round(amount * 100)
  if (!Number.isFinite(amount) || cents < 1 || amount > 1000000 || Math.abs(amount * 100 - cents) > 0.000001) throw new Error('Introdu o sumă validă în lei, cu cel mult două zecimale.')
  if (!isValidDateOnly(dueDate)) throw new Error('Introdu o dată reală pentru scadență.')
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(billingPeriod)) throw new Error('Alege luna facturii.')
  return { provider, serviceType, amount: amount.toFixed(2), dueDate, billingPeriod }
}

export async function addUtilityBill(input: UtilityBillInput) {
  const user = await getAuthenticatedUserForUtilities()
  const householdId = await getHouseholdId(user.id, user.name || 'familiei')
  await ensureUtilityBillsTable()
  const values = validateUtilityBill(input)
  const id = randomUUID()
  const referenceEncrypted = encryptUtilityBillReference(input.reference, householdId, id)
  await db.insert(utilityBills).values({
    id, householdId, userId: user.id, ...values, referenceEncrypted, currency: 'RON',
  })
  revalidatePath('/utilities')
}

export async function updateUtilityBill(id: string, input: UtilityBillInput) {
  if (!isUtilityBillId(id)) throw new Error('Factura selectată nu este validă.')
  const user = await getAuthenticatedUserForUtilities()
  const householdId = await getHouseholdId(user.id, user.name || 'familiei')
  const values = validateUtilityBill(input)
  await ensureUtilityPaymentsTable()
  await db.transaction(async (tx) => {
    const [bill] = await tx.select({ paid: utilityBills.paid, provider: utilityBills.provider }).from(utilityBills)
      .where(and(eq(utilityBills.id, id), eq(utilityBills.householdId, householdId))).for('update')
    if (!bill) throw new Error('Factura nu a fost găsită în gospodărie.')
    if (bill.paid) throw new Error('O factură achitată nu poate fi modificată.')
    const [payment] = await tx.select({ id: utilityPayments.id }).from(utilityPayments)
      .where(and(eq(utilityPayments.billId, id), eq(utilityPayments.householdId, householdId))).limit(1)
    if (payment) throw new Error('Factura are istoric de plată și nu poate fi modificată.')
    await tx.update(utilityBills).set({ ...values, ...(bill.provider !== values.provider ? { referenceEncrypted: null } : {}), updatedAt: new Date() }).where(eq(utilityBills.id, id))
  })
  revalidatePath('/utilities')
}

export async function setUtilityBillReference(id: string, reference: string) {
  if (!isUtilityBillId(id)) throw new Error('Factura selectată nu este validă.')
  const user = await getAuthenticatedUserForUtilities()
  const householdId = await getHouseholdId(user.id, user.name || 'familiei')
  await ensureUtilityPaymentsTable()
  const referenceEncrypted = encryptUtilityBillReference(reference, householdId, id)
  await db.transaction(async (tx) => {
    const [bill] = await tx.select({ id: utilityBills.id }).from(utilityBills)
      .where(and(eq(utilityBills.id, id), eq(utilityBills.householdId, householdId))).for('update')
    if (!bill) throw new Error('Factura nu a fost găsită în gospodărie.')
    const [payment] = await tx.select({ id: utilityPayments.id }).from(utilityPayments).where(and(
      eq(utilityPayments.billId, id), eq(utilityPayments.householdId, householdId),
      inArray(utilityPayments.status, ['pending', 'processing', 'succeeded']),
    )).limit(1)
    if (payment) throw new Error('Referința unei facturi cu plată activă sau confirmată nu poate fi modificată.')
    await tx.update(utilityBills).set({ referenceEncrypted, updatedAt: new Date() }).where(eq(utilityBills.id, id))
  })
  revalidatePath('/utilities')
}

export async function markUtilityBillPaid(id: string, paid: boolean) {
  if (!isUtilityBillId(id)) throw new Error('Factura selectată nu este validă.')
  if (typeof paid !== 'boolean') throw new Error('Starea plății nu este validă.')
  const user = await getAuthenticatedUserForUtilities()
  const householdId = await getHouseholdId(user.id, user.name || 'familiei')
  await ensureUtilityPaymentsTable()
  await db.transaction(async (tx) => {
    const [bill] = await tx.select({ id: utilityBills.id }).from(utilityBills)
      .where(and(eq(utilityBills.id, id), eq(utilityBills.householdId, householdId))).for('update')
    if (!bill) throw new Error('Factura nu a fost găsită în gospodărie.')
    const [payment] = await tx.select({ id: utilityPayments.id }).from(utilityPayments).where(and(
      eq(utilityPayments.billId, id), eq(utilityPayments.householdId, householdId),
      inArray(utilityPayments.status, ['pending', 'processing', 'succeeded']),
    )).limit(1)
    if (payment) throw new Error('Starea unei plăți online nu poate fi modificată manual.')
    await tx.update(utilityBills).set({ paid, paidAt: paid ? new Date() : null, updatedAt: new Date() }).where(eq(utilityBills.id, id))
  })
  revalidatePath('/utilities')
}

export async function getUtilityPaymentQuote(id: string) {
  if (!isUtilityBillId(id)) return { ok: false as const, message: 'Factura nu este validă.' }
  try {
    const user = await getAuthenticatedUserForUtilities()
    const householdId = await getHouseholdId(user.id, user.name || 'familiei')
    if (isLocalPaymentDemo()) {
      await ensureUtilityPaymentsTable()
      const [bill] = await db.select().from(utilityBills).where(and(eq(utilityBills.id, id), eq(utilityBills.householdId, householdId))).limit(1)
      if (!bill || bill.paid) throw new UtilityPaymentError('Factura nu este disponibilă pentru simulare.')
      const [active] = await db.select({ id: utilityPayments.id }).from(utilityPayments).where(and(
        eq(utilityPayments.billId, id), eq(utilityPayments.householdId, householdId),
        inArray(utilityPayments.status, ['pending', 'processing', 'succeeded']),
      )).limit(1)
      if (active) throw new UtilityPaymentError('Factura are deja o plată simulată sau în verificare.')
      return { ok: true as const, quote: {
        provider: bill.provider, amount: bill.amount, currency: bill.currency, mode: 'demo' as const,
        creditorName: 'Simulare locală CasaSmart', creditorIban: 'Nu se transferă bani',
        referenceHint: bill.referenceEncrypted ? utilityBillReferenceHint(bill.referenceEncrypted, householdId, bill.id) : 'Demo local',
        token: 'casasmart-local-demo-v1',
      } }
    }
    return { ok: true as const, quote: await getSmartPayQuote(householdId, id, user.id) }
  } catch (error) {
    return { ok: false as const, message: error instanceof UtilityPaymentError ? error.message : 'Datele plății nu pot fi verificate acum.' }
  }
}

export async function startUtilityPayment(id: string, quoteToken: string) {
  if (!isUtilityBillId(id)) return { ok: false as const, message: 'Factura nu este validă.' }
  try {
    const user = await getAuthenticatedUserForUtilities()
    const householdId = await getHouseholdId(user.id, user.name || 'familiei')
    if (isLocalPaymentDemo()) {
      if (quoteToken !== 'casasmart-local-demo-v1') throw new UtilityPaymentError('Confirmarea simulării nu este validă.')
      await ensureUtilityPaymentsTable()
      const paymentId = randomUUID()
      await db.transaction(async (tx) => {
        const [bill] = await tx.select().from(utilityBills).where(and(eq(utilityBills.id, id), eq(utilityBills.householdId, householdId))).for('update')
        if (!bill || bill.paid) throw new UtilityPaymentError('Factura nu este disponibilă pentru simulare.')
        const [active] = await tx.select({ id: utilityPayments.id }).from(utilityPayments).where(and(
          eq(utilityPayments.billId, id), eq(utilityPayments.householdId, householdId),
          inArray(utilityPayments.status, ['pending', 'processing', 'succeeded']),
        )).limit(1)
        if (active) throw new UtilityPaymentError('Factura are deja o plată simulată sau în verificare.')
        await tx.insert(utilityPayments).values({
          id: paymentId, householdId, billId: id, providerKey: 'casasmart-local-demo', status: 'succeeded',
          amount: bill.amount, currency: bill.currency, idempotencyKey: randomUUID(),
          providerReference: 'local-demo-' + randomUUID(), confirmedAt: new Date(),
        })
      })
      revalidatePath('/utilities')
      return { ok: true as const, redirectUrl: '/utilities?payment=simulated' }
    }
    const result = await beginSmartPay(householdId, id, user.id, quoteToken)
    revalidatePath('/utilities')
    return { ok: true as const, redirectUrl: result.redirectUrl }
  } catch (error) {
    return { ok: false as const, message: error instanceof UtilityPaymentError ? error.message : 'Plata nu poate fi inițiată acum. Verifică starea înainte de a încerca din nou.' }
  }
}

export async function checkUtilityPayment(id: string) {
  if (!isUtilityBillId(id)) return { ok: false as const, message: 'Factura nu este validă.' }
  try {
    const user = await getAuthenticatedUserForUtilities()
    const householdId = await getHouseholdId(user.id, user.name || 'familiei')
    const result = await checkSmartPay(householdId, id)
    revalidatePath('/utilities')
    return { ok: true as const, state: result.state, requiresSignature: result.requiresSignature, signatureUrl: result.signatureUrl }
  } catch (error) {
    return { ok: false as const, message: error instanceof UtilityPaymentError ? error.message : 'Starea plății nu poate fi verificată acum.' }
  }
}

function hasUtilityPaymentBillConstraint(error: unknown) {
  let current: unknown = error
  for (let depth = 0; depth < 4 && current && typeof current === 'object'; depth += 1) {
    const details = current as { code?: unknown; constraint?: unknown; cause?: unknown }
    if (details.code === '23503' && details.constraint === 'utility_payment_bill_household_fk') return true
    current = details.cause
  }
  return false
}

export async function deleteUtilityBill(id: string) {
  if (!isUtilityBillId(id)) throw new Error('Factura selectată nu este validă.')
  const user = await getAuthenticatedUserForUtilities()
  const householdId = await getHouseholdId(user.id, user.name || 'familiei')
  await ensureUtilityPaymentsTable()
  const [payment] = await db.select({ id: utilityPayments.id }).from(utilityPayments).where(and(
    eq(utilityPayments.billId, id),
    eq(utilityPayments.householdId, householdId),
  )).limit(1)
  if (payment) throw new Error('Factura are istoric de plată și nu poate fi ștearsă.')

  try {
    await db.delete(utilityBills).where(and(eq(utilityBills.id, id), eq(utilityBills.householdId, householdId)))
  } catch (error) {
    if (hasUtilityPaymentBillConstraint(error)) {
      throw new Error('Factura are istoric de plată și nu poate fi ștearsă.')
    }
    throw error
  }
  revalidatePath('/utilities')
}


export async function addInventoryItem(input: { name: string; category: string; quantity: number; unit: string; minimum: number; barcode?: string; photo?: string }) {
  const user = await getUser()
  const householdId = await getHouseholdId(user.id, user.name || 'familiei')
  const name = cleanName(input.name)
  await ensureHouseholdCustomizationTable()
  const preference = await db.execute<{ customCategories: unknown }>(sql`SELECT "customCategories" FROM household_customization WHERE "householdId" = ${householdId} LIMIT 1`)
  const storedCategories = preference.rows[0]?.customCategories
  const allowedCategories = [...defaultInventoryCategories, ...normalizeCustomCategories(typeof storedCategories === 'string' ? JSON.parse(storedCategories) : storedCategories)]
  const category = String(input.category || 'Altele').trim()
  if (!allowedCategories.includes(category)) throw new Error('Alege o categorie disponibilă în gospodărie.')
  const photo = String(input.photo ?? '')
  if (photo && (!photo.startsWith('data:image/jpeg;base64,') || photo.length > 420_000)) {
    throw new Error('Fotografia este prea mare. Încearcă din nou cu o imagine mai mică.')
  }
  const quantity = Number(input.quantity)
  const minimum = Number(input.minimum)
  if (!Number.isFinite(quantity) || quantity < 0 || !Number.isFinite(minimum) || minimum < 0) throw new Error('Cantitatea sau pragul minim nu este valid.')

  await db.insert(inventoryItems).values({
    id: randomUUID(), householdId, userId: user.id, name,
    category: category.slice(0, 40),
    quantity: String(quantity), unit: String(input.unit || 'buc').slice(0, 16),
    minimum: String(minimum), barcode: input.barcode?.trim().slice(0, 80) || null, photo: photo || null,
  })
  if (quantity <= minimum) await addShoppingIfMissing(householdId, user.id, name, input.unit || 'buc')
  revalidatePath('/')
}


function productCatalogResult(item: typeof productCatalog.$inferSelect) {
  return {
    name: item.name,
    brand: item.brand,
    quantity: item.quantity,
    categories: item.categories,
    productType: item.productType,
    category: item.category,
    imageUrl: item.imageUrl,
    productUrl: item.productUrl,
  }
}

export async function lookupProductByBarcode(value: string) {
  const barcode = String(value ?? '').replace(/\\D/g, '').slice(0, 80)
  if (!barcode) return null

  await ensureProductCatalogTable()
  const [cached] = await db.select().from(productCatalog).where(eq(productCatalog.barcode, barcode)).limit(1)
  if (cached) return productCatalogResult(cached)

  const user = await getUser()
  const householdId = await getHouseholdId(user.id, user.name || 'familiei')
  const [householdItem] = await db.select({
    name: inventoryItems.name,
    category: inventoryItems.category,
  }).from(inventoryItems).where(and(
    eq(inventoryItems.householdId, householdId),
    eq(inventoryItems.barcode, barcode),
  )).limit(1)
  if (householdItem) {
    return {
      name: householdItem.name,
      brand: '',
      quantity: '',
      categories: householdItem.category,
      productType: 'Produs',
      category: householdItem.category,
      imageUrl: '',
      productUrl: '',
    }
  }

  const params = new URLSearchParams({
    product_type: 'all',
    lc: 'ro',
    tags_lc: 'ro',
    cc: 'ro',
    fields: 'product_name,product_name_ro,brands,quantity,categories,categories_tags,product_type,image_front_url,url',
  })
  const response = await fetch(`https://world.openfoodfacts.org/api/v3/product/${encodeURIComponent(barcode)}?${params}`, {
    headers: { 'User-Agent': 'CasaSmart/1.0 (https://casasmart-setup.vercel.app)' },
    signal: AbortSignal.timeout(7000),
    cache: 'no-store',
  })
  if (!response.ok) return null

  const result = await response.json() as {
    status?: string
    product?: {
      product_name_ro?: string
      product_name?: string
      brands?: string
      quantity?: string
      categories?: string
      categories_tags?: Array<string | { lc_name?: string; name?: string }>
      product_type?: string
      image_front_url?: string
      url?: string
    }
    product_type?: string
  }
  if (!result.product || result.status === 'failure') return null

  const product = result.product
  const name = product.product_name_ro?.trim() || product.product_name?.trim() || ''
  if (!name) return null
  const productType = String(product.product_type || result.product_type || '').toLowerCase()
  const category = productType === 'food' ? 'Alimente' : productType === 'beauty' ? 'Igienă' : 'Altele'
  const catalogCategory = Array.isArray(product.categories_tags)
    ? product.categories_tags.map((tag) => typeof tag === 'string' ? tag.replace(/^[a-z]{2}:/i, '').replace(/-/g, ' ') : tag.lc_name || tag.name || '').filter(Boolean).slice(0, 3).join(', ')
    : ''
  const categories = catalogCategory || product.categories?.split(',').map((item) => item.trim()).filter(Boolean).slice(0, 3).join(', ') || ''
  const productDetails = {
    name: name.slice(0, 200),
    brand: product.brands?.trim().slice(0, 200) || '',
    quantity: product.quantity?.trim().slice(0, 100) || '',
    categories: categories.slice(0, 500),
    productType: productType === 'food' ? 'Aliment' : productType === 'beauty' ? 'Produs de igienă sau cosmetic' : productType === 'petfood' ? 'Hrană pentru animale' : 'Produs',
    category,
    imageUrl: product.image_front_url?.trim().slice(0, 500) || '',
    productUrl: product.url?.trim().slice(0, 500) || '',
  }

  await db.insert(productCatalog).values({
    barcode,
    ...productDetails,
    source: 'open-food-facts',
  }).onConflictDoUpdate({
    target: productCatalog.barcode,
    set: { ...productDetails, source: 'open-food-facts', updatedAt: new Date() },
  })

  return productDetails
}

export async function searchProductsByName(value: string) {
  const query = String(value ?? '').trim().replace(/\s+/g, ' ').slice(0, 80)
  if (query.length < 3) return []

  await ensureProductCatalogTable()
  const pattern = '%' + query.replace(/[\\%_]/g, '\\$&') + '%'
  const namePrefix = query + '%'
  const isRomanianBeerQuery = query.toLocaleLowerCase('ro-RO') === 'bere'
  const categoryPatterns = isRomanianBeerQuery ? [pattern, '%beer%'] : [pattern]
  const categoryConditions = categoryPatterns.map((categoryPattern) => ilike(productCatalog.categories, categoryPattern))
  const catalogMatches = await db.select().from(productCatalog)
    .where(or(
      ilike(productCatalog.name, pattern),
      ilike(productCatalog.brand, pattern),
      ...categoryConditions,
    ))
    .orderBy(
      sql<number>`CASE
        WHEN lower(${productCatalog.name}) = lower(${query}) THEN 0
        WHEN ${productCatalog.name} ILIKE ${namePrefix} THEN 1
        WHEN ${productCatalog.brand} ILIKE ${namePrefix} THEN 2
        WHEN ${productCatalog.categories} ILIKE ${pattern} OR (${isRomanianBeerQuery} AND ${productCatalog.categories} ILIKE '%beer%') THEN 3
        ELSE 4
      END`,
      asc(productCatalog.name),
      desc(productCatalog.updatedAt),
    )
    .limit(8)

  const user = await getUser()
  const householdId = await getHouseholdId(user.id, user.name || 'familiei')
  const inventoryMatches = await db.select({
    barcode: inventoryItems.barcode,
    name: inventoryItems.name,
    category: inventoryItems.category,
  }).from(inventoryItems).where(and(
    eq(inventoryItems.householdId, householdId),
    ilike(inventoryItems.name, pattern),
  )).limit(8)

  const results = new Map<string, {
    barcode: string | null
    suggestion?: boolean
    name: string
    brand: string
    quantity: string
    categories: string
    productType: string
    category: string
    imageUrl: string
    productUrl: string
  }>()

  for (const item of catalogMatches) {
    if (!results.has(item.barcode)) {
      results.set(item.barcode, { ...productCatalogResult(item), barcode: item.barcode })
    }
  }
  for (const item of inventoryMatches) {
    if (!item.barcode || results.has(item.barcode)) continue
    results.set(item.barcode, {
      barcode: item.barcode,
      name: item.name,
      brand: '',
      quantity: '',
      categories: item.category,
      productType: 'Produs',
      category: item.category,
      imageUrl: '',
      productUrl: '',
    })
  }
  const catalogResults = [...results.values()].slice(0, 8)
  const suggestions = searchLocalProductSuggestions(query, 8).map((item) => ({
    ...item,
    quantity: '',
    barcode: null,
    productType: 'Sugestie orientativă',
    imageUrl: '',
    productUrl: '',
    suggestion: true,
  }))
  return [...catalogResults, ...suggestions]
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

export async function addPantryStarterPack() {
  const user = await getUser()
  const householdId = await getHouseholdId(user.id, user.name || 'familiei')
  const starterItems = [
    { name: 'Făină', quantity: '1', unit: 'pachet' },
    { name: 'Mălai', quantity: '1', unit: 'pachet' },
    { name: 'Zahăr', quantity: '1', unit: 'pachet' },
    { name: 'Apă plată', quantity: '1', unit: 'bax' },
    { name: 'Condimente', quantity: '1', unit: 'set' },
  ]
  const existing = await db.select({ name: shoppingItems.name }).from(shoppingItems).where(and(
    eq(shoppingItems.householdId, householdId), eq(shoppingItems.checked, false),
  ))
  const normalize = (value: string) => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('ro-RO').trim()
  const existingNames = new Set(existing.map((item) => normalize(item.name)))
  const missingItems = starterItems.filter((item) => !existingNames.has(normalize(item.name)))
  if (missingItems.length) {
    await db.insert(shoppingItems).values(missingItems.map((item) => ({
      id: randomUUID(), householdId, userId: user.id, ...item,
    })))
    revalidatePath('/')
  }
  return { added: missingItems.length, alreadyPresent: starterItems.length - missingItems.length }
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
  const session = await auth.api.getSession({ headers: await headers() })
  if (!session?.user) return null
  const user = session.user
  const householdId = await getHouseholdId(user.id, user.name || 'familiei')
  const token = 'v2_' + randomBytes(24).toString('base64url')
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
  const session = await auth.api.getSession({ headers: await headers() })
  if (!session?.user) throw new Error('Autentifică-te pentru a accepta invitația.')
  if (typeof token !== 'string' || !/^v2_[A-Za-z0-9_-]{32}$/.test(token)) {
    throw new Error('Invitația a expirat sau nu mai este validă. Cere un link nou.')
  }
  const user = session.user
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

export async function getUtilityBankTransferDetails(id: string) {
  if (!isUtilityBillId(id)) return { ok: false as const, message: 'Factura nu este validă.' }
  try {
    const user = await getAuthenticatedUserForUtilities()
    const householdId = await getHouseholdId(user.id, user.name || 'familiei')
    await ensureUtilityPaymentsTable()
    const [bill] = await db.select().from(utilityBills).where(and(
      eq(utilityBills.id, id), eq(utilityBills.householdId, householdId),
    )).limit(1)
    if (!bill || bill.paid) return { ok: false as const, message: 'Factura nu este disponibilă pentru transfer.' }
    const [payment] = await db.select({ id: utilityPayments.id }).from(utilityPayments).where(and(
      eq(utilityPayments.billId, id), eq(utilityPayments.householdId, householdId),
      inArray(utilityPayments.status, ['pending', 'processing', 'succeeded']),
    )).limit(1)
    if (payment) return { ok: false as const, message: 'Verifică plata existentă înainte de un transfer nou.' }
    const reference = bill.referenceEncrypted ? decryptUtilityBillReference(bill.referenceEncrypted, householdId, id) : null
    return { ok: true as const, details: { provider: bill.provider, amount: bill.amount, currency: bill.currency, reference } }
  } catch {
    return { ok: false as const, message: 'Datele facturii nu pot fi încărcate acum.' }
  }
}

export async function getGuestImportAvailable() {
  const session = await auth.api.getSession({ headers: await headers() })
  if (!session?.user) return false
  const id = readGuestSession((await cookies()).get(guestCookieName)?.value, process.env.BETTER_AUTH_SECRET)
  if (!id) return false
  const [guest] = await db.select({ id: households.id }).from(households).where(and(
    eq(households.id, id), eq(households.userId, 'guest:' + id),
  )).limit(1)
  if (!guest) return false
  await setupFinance()
  const [inventory, shopping, finance] = await Promise.all([
    db.select({ id: inventoryItems.id }).from(inventoryItems).where(eq(inventoryItems.householdId, id)).limit(1),
    db.select({ id: shoppingItems.id }).from(shoppingItems).where(eq(shoppingItems.householdId, id)).limit(1),
    db.execute<{ found: boolean }>(sql`SELECT EXISTS(SELECT 1 FROM family_finance WHERE home=${id}) AS found`),
  ])
  return inventory.length > 0 || shopping.length > 0 || finance.rows[0]?.found === true
}

export async function importGuestHousehold() {
  const session = await auth.api.getSession({ headers: await headers() })
  if (!session?.user) return false
  const cookieStore = await cookies()
  const id = readGuestSession(cookieStore.get(guestCookieName)?.value, process.env.BETTER_AUTH_SECRET)
  if (!id) return false
  const target = await getHouseholdId(session.user.id, session.user.name || 'familiei')
  await setupFinance()
  const imported = await db.transaction(async (tx) => {
    const [guest] = await tx.select({ id: households.id }).from(households).where(and(
      eq(households.id, id), eq(households.userId, 'guest:' + id),
    )).for('update')
    if (!guest || guest.id === target) return false
    await tx.update(inventoryItems).set({ householdId: target, userId: session.user.id }).where(eq(inventoryItems.householdId, id))
    await tx.update(shoppingItems).set({ householdId: target, userId: session.user.id }).where(eq(shoppingItems.householdId, id))
    await tx.execute(sql`INSERT INTO family_finance (home,id,kind,day,category,note,bani)
      SELECT ${target},id,kind,day,category,note,bani FROM family_finance WHERE home=${id}
      ON CONFLICT(home,id) DO NOTHING`)
    await tx.execute(sql`DELETE FROM family_finance WHERE home=${id}`)
    return true
  })
  if (imported) {
    cookieStore.set(guestCookieName, '', { httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'lax', path: '/', maxAge: 0 })
    revalidatePath('/')
  }
  return imported
}
