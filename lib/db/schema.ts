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

export const financeAccounts = pgTable('finance_account', {
  id: text('id').primaryKey(),
  householdId: text('householdId').notNull(),
  userId: text('userId').notNull(),
  name: text('name').notNull(),
  type: text('type').notNull().default('bank'),
  currency: text('currency').notNull().default('RON'),
  openingBalance: numeric('openingBalance', { precision: 12, scale: 2 }).notNull().default('0'),
  createdAt: timestamp('createdAt').notNull().defaultNow(),
})

export const financeCategories = pgTable('finance_category', {
  id: text('id').primaryKey(),
  householdId: text('householdId').notNull(),
  name: text('name').notNull(),
  kind: text('kind').notNull().default('expense'),
  monthlyLimit: numeric('monthlyLimit', { precision: 12, scale: 2 }),
  createdAt: timestamp('createdAt').notNull().defaultNow(),
})

export const financeTransactions = pgTable('finance_transaction', {
  id: text('id').primaryKey(),
  householdId: text('householdId').notNull(),
  userId: text('userId').notNull(),
  kind: text('kind').notNull(),
  amount: numeric('amount', { precision: 12, scale: 2 }).notNull(),
  currency: text('currency').notNull().default('RON'),
  occurredOn: timestamp('occurredOn').notNull(),
  accountId: text('accountId'),
  categoryId: text('categoryId'),
  merchant: text('merchant'),
  paymentMethod: text('paymentMethod'),
  description: text('description'),
  recurring: boolean('recurring').notNull().default(false),
  createdAt: timestamp('createdAt').notNull().defaultNow(),
})

export const financeBudgetMonths = pgTable('finance_budget_month', {
  id: text('id').primaryKey(),
  householdId: text('householdId').notNull(),
  month: text('month').notNull(),
  totalLimit: numeric('totalLimit', { precision: 12, scale: 2 }),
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
