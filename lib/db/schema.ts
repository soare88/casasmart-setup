import { boolean, numeric, pgTable, text, timestamp } from 'drizzle-orm/pg-core'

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
  expiresAt: timestamp('expiresAt'),
  storage: text('storage'),
  store: text('store'),
  updatedAt: timestamp('updatedAt').notNull().defaultNow(),
  createdAt: timestamp('createdAt').notNull().defaultNow(),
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
  category: text('category'),
  store: text('store'),
  createdAt: timestamp('createdAt').notNull().defaultNow(),
})

export const stockEvents = pgTable('stock_event', {
  id: text('id').primaryKey(),
  householdId: text('householdId').notNull(),
  userId: text('userId').notNull(),
  itemId: text('itemId'),
  itemName: text('itemName').notNull(),
  delta: numeric('delta', { precision: 12, scale: 2 }).notNull(),
  reason: text('reason').notNull(),
  createdAt: timestamp('createdAt').notNull().defaultNow(),
})
