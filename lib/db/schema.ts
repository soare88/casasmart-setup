import { sql } from 'drizzle-orm'
import { boolean, check, foreignKey, index, numeric, pgTable, text, timestamp, uniqueIndex } from 'drizzle-orm/pg-core'

export const user = pgTable('user', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  email: text('email').notNull().unique(),
  emailVerified: boolean('emailVerified').notNull().default(false),
  image: text('image'),
  createdAt: timestamp('createdAt').notNull().defaultNow(),
  updatedAt: timestamp('updatedAt').notNull().defaultNow(),
})

export const session = pgTable('session', {
  id: text('id').primaryKey(),
  expiresAt: timestamp('expiresAt').notNull(),
  token: text('token').notNull().unique(),
  createdAt: timestamp('createdAt').notNull().defaultNow(),
  updatedAt: timestamp('updatedAt').notNull().defaultNow(),
  ipAddress: text('ipAddress'),
  userAgent: text('userAgent'),
  userId: text('userId').notNull(),
})

export const account = pgTable('account', {
  id: text('id').primaryKey(),
  accountId: text('accountId').notNull(),
  providerId: text('providerId').notNull(),
  userId: text('userId').notNull(),
  accessToken: text('accessToken'),
  refreshToken: text('refreshToken'),
  idToken: text('idToken'),
  accessTokenExpiresAt: timestamp('accessTokenExpiresAt'),
  refreshTokenExpiresAt: timestamp('refreshTokenExpiresAt'),
  scope: text('scope'),
  password: text('password'),
  createdAt: timestamp('createdAt').notNull().defaultNow(),
  updatedAt: timestamp('updatedAt').notNull().defaultNow(),
})

export const verification = pgTable('verification', {
  id: text('id').primaryKey(),
  identifier: text('identifier').notNull(),
  value: text('value').notNull(),
  expiresAt: timestamp('expiresAt').notNull(),
  createdAt: timestamp('createdAt').defaultNow(),
  updatedAt: timestamp('updatedAt').defaultNow(),
})

export const households = pgTable('household', {
  id: text('id').primaryKey(),
  userId: text('userId').notNull(),
  name: text('name').notNull(),
  createdAt: timestamp('createdAt').notNull().defaultNow(),
})

export const householdMembers = pgTable('household_member', {
  id: text('id').primaryKey(),
  householdId: text('householdId').notNull(),
  userId: text('userId').notNull(),
  role: text('role').notNull().default('member'),
  joinedAt: timestamp('joinedAt').notNull().defaultNow(),
})

export const householdInvites = pgTable('household_invite', {
  id: text('id').primaryKey(),
  householdId: text('householdId').notNull(),
  userId: text('userId').notNull(),
  token: text('token').notNull().unique(),
  expiresAt: timestamp('expiresAt').notNull(),
  createdAt: timestamp('createdAt').notNull().defaultNow(),
})

export const inventoryItems = pgTable('inventory_item', {
  id: text('id').primaryKey(),
  householdId: text('householdId').notNull(),
  userId: text('userId').notNull(),
  name: text('name').notNull(),
  category: text('category').notNull().default('Altele'),
  quantity: numeric('quantity', { precision: 12, scale: 2 }).notNull().default('0'),
  unit: text('unit').notNull().default('buc'),
  minimum: numeric('minimum', { precision: 12, scale: 2 }).notNull().default('1'),
  barcode: text('barcode'),
  photo: text('photo'),
  updatedAt: timestamp('updatedAt').notNull().defaultNow(),
  createdAt: timestamp('createdAt').notNull().defaultNow(),
})

export const productCatalog = pgTable('product_catalog', {
  barcode: text('barcode').primaryKey(),
  name: text('name').notNull(),
  brand: text('brand').notNull().default(''),
  quantity: text('quantity').notNull().default(''),
  categories: text('categories').notNull().default(''),
  productType: text('productType').notNull().default('Produs'),
  category: text('category').notNull().default('Altele'),
  imageUrl: text('imageUrl').notNull().default(''),
  productUrl: text('productUrl').notNull().default(''),
  source: text('source').notNull().default('open-food-facts'),
  createdAt: timestamp('createdAt').notNull().defaultNow(),
  updatedAt: timestamp('updatedAt').notNull().defaultNow(),
})

export const shoppingItems = pgTable('shopping_item', {
  id: text('id').primaryKey(),
  householdId: text('householdId').notNull(),
  userId: text('userId').notNull(),
  name: text('name').notNull(),
  quantity: numeric('quantity', { precision: 12, scale: 2 }).notNull().default('1'),
  unit: text('unit').notNull().default('buc'),
  estimatedPrice: numeric('estimatedPrice', { precision: 12, scale: 2 }),
  checked: boolean('checked').notNull().default(false),
  createdAt: timestamp('createdAt').notNull().defaultNow(),
})


export const utilityBills = pgTable('utility_bill', {
  id: text('id').primaryKey(),
  householdId: text('householdId').notNull(),
  userId: text('userId').notNull(),
  provider: text('provider').notNull(),
  serviceType: text('serviceType').notNull(),
  amount: numeric('amount', { precision: 12, scale: 2 }).notNull(),
  currency: text('currency').notNull().default('RON'),
  dueDate: text('dueDate').notNull(),
  billingPeriod: text('billingPeriod').notNull(),
  paid: boolean('paid').notNull().default(false),
  paidAt: timestamp('paidAt'),
  createdAt: timestamp('createdAt').notNull().defaultNow(),
  updatedAt: timestamp('updatedAt').notNull().defaultNow(),
}, (table) => [
  uniqueIndex('utility_bill_id_household_unique').on(table.id, table.householdId),
])

export const utilityPayments = pgTable('utility_payment', {
  id: text('id').primaryKey(),
  householdId: text('householdId').notNull(),
  billId: text('billId').notNull(),
  providerKey: text('providerKey').notNull(),
  status: text('status').notNull().default('pending'),
  amount: numeric('amount', { precision: 12, scale: 2 }).notNull(),
  currency: text('currency').notNull().default('RON'),
  idempotencyKey: text('idempotencyKey').notNull(),
  providerReference: text('providerReference'),
  providerEventId: text('providerEventId'),
  createdAt: timestamp('createdAt').notNull().defaultNow(),
  updatedAt: timestamp('updatedAt').notNull().defaultNow(),
  confirmedAt: timestamp('confirmedAt'),
}, (table) => [
  foreignKey({
    columns: [table.billId, table.householdId],
    foreignColumns: [utilityBills.id, utilityBills.householdId],
    name: 'utility_payment_bill_household_fk',
  }).onDelete('restrict'),
  check('utility_payment_positive_amount_check', sql`${table.amount} > 0`),
  check('utility_payment_currency_check', sql`${table.currency} ~ '^[A-Z]{3}
  uniqueIndex('utility_payment_provider_event_unique').on(table.providerKey, table.providerEventId),
  index('utility_payment_household_created_idx').on(table.householdId, table.createdAt),
  index('utility_payment_bill_created_idx').on(table.billId, table.createdAt),
])
`),
  check('utility_payment_provider_key_check', sql`length(btrim(${table.providerKey})) > 0`),
  check('utility_payment_idempotency_key_check', sql`length(btrim(${table.idempotencyKey})) > 0`),
  uniqueIndex('utility_payment_idempotency_unique').on(table.idempotencyKey),
  uniqueIndex('utility_payment_bill_active_unique').on(table.billId).where(sql`${table.status} IN ('pending', 'processing')`),
  uniqueIndex('utility_payment_provider_ref_unique').on(table.providerKey, table.providerReference),
  uniqueIndex('utility_payment_provider_event_unique').on(table.providerKey, table.providerEventId),
  index('utility_payment_household_created_idx').on(table.householdId, table.createdAt),
  index('utility_payment_bill_created_idx').on(table.billId, table.createdAt),
])
