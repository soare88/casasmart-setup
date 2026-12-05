'use server'

import { and, eq } from 'drizzle-orm'
import { revalidatePath } from 'next/cache'
import { randomUUID } from 'node:crypto'
import { db } from '@/lib/db'
import { financeAccounts, financeBudgetMonths, financeCategories, financeTransactions } from '@/lib/db/schema'
import { getCurrentHousehold } from '@/lib/household-auth'

const ACCOUNT_TYPES = ['cash', 'bank', 'card', 'savings', 'other'] as const
const CATEGORY_KINDS = ['expense', 'income'] as const
const TRANSACTION_KINDS = ['expense', 'income'] as const
const MAX_AMOUNT = 1_000_000_000
const MONTH_PATTERN = /^\d{4}-(0[1-9]|1[0-2])$/
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/

type AccountInput = { name: string; type: string; openingBalance?: number }
type CategoryInput = { name: string; kind: string; monthlyLimit?: number | null }
type TransactionInput = {
  kind: string
  amount: number
  occurredOn: string
  accountId: string
  categoryId?: string | null
  merchant?: string
  paymentMethod?: string
  description?: string
  recurring?: boolean
}

function cleanText(value: unknown, maxLength: number, label: string) {
  const text = String(value ?? '').trim().slice(0, maxLength)
  if (!text) throw new Error(`${label} este obligatoriu.`)
  return text
}

function optionalText(value: unknown, maxLength: number) {
  return String(value ?? '').trim().slice(0, maxLength) || null
}

function parseAmount(value: unknown, label: string, { allowZero = false } = {}) {
  const amount = Number(value)
  const lowest = allowZero ? 0 : Number.EPSILON
  if (!Number.isFinite(amount) || amount < lowest || amount > MAX_AMOUNT) {
    throw new Error(`${label} nu este valid.`)
  }
  return Math.round(amount * 100) / 100
}

function parseOptionalAmount(value: unknown, label: string) {
  if (value === null || value === undefined || value === '') return null
  return parseAmount(value, label, { allowZero: true })
}

function parseChoice<T extends string>(value: unknown, choices: readonly T[], label: string): T {
  const choice = choices.find((option) => option === value)
  if (!choice) throw new Error(`${label} nu este valid.`)
  return choice
}

function parseDay(value: unknown) {
  const text = String(value ?? '')
  if (!DATE_PATTERN.test(text)) throw new Error('Data tranzacției nu este validă.')
  const date = new Date(`${text}T12:00:00Z`)
  if (Number.isNaN(date.getTime())) throw new Error('Data tranzacției nu este validă.')
  return date
}

function parseMonth(value: unknown) {
  const text = String(value ?? '')
  if (!MONTH_PATTERN.test(text)) throw new Error('Luna selectată nu este validă.')
  return text
}

async function assertOwned(table: typeof financeAccounts | typeof financeCategories, id: string, householdId: string, label: string) {
  const [row] = await db.select({ id: table.id }).from(table)
    .where(and(eq(table.id, id), eq(table.householdId, householdId))).limit(1)
  if (!row) throw new Error(`${label} nu există în casa ta.`)
}

function revalidateBudget() {
  revalidatePath('/')
}

export async function createFinanceAccount(input: AccountInput) {
  const { user, householdId } = await getCurrentHousehold()
  await db.insert(financeAccounts).values({
    id: randomUUID(),
    householdId,
    userId: user.id,
    name: cleanText(input.name, 60, 'Numele contului'),
    type: parseChoice(input.type, ACCOUNT_TYPES, 'Tipul contului'),
    openingBalance: String(parseAmount(input.openingBalance ?? 0, 'Soldul inițial', { allowZero: true })),
  })
  revalidateBudget()
}

export async function createFinanceCategory(input: CategoryInput) {
  const { householdId } = await getCurrentHousehold()
  const monthlyLimit = parseOptionalAmount(input.monthlyLimit, 'Limita categoriei')
  await db.insert(financeCategories).values({
    id: randomUUID(),
    householdId,
    name: cleanText(input.name, 40, 'Numele categoriei'),
    kind: parseChoice(input.kind, CATEGORY_KINDS, 'Tipul categoriei'),
    monthlyLimit: monthlyLimit === null ? null : String(monthlyLimit),
  })
  revalidateBudget()
}

export async function setFinanceCategoryLimit(id: string, monthlyLimit: number | null) {
  const { householdId } = await getCurrentHousehold()
  await assertOwned(financeCategories, id, householdId, 'Categoria')
  const limit = parseOptionalAmount(monthlyLimit, 'Limita categoriei')
  await db.update(financeCategories)
    .set({ monthlyLimit: limit === null ? null : String(limit) })
    .where(and(eq(financeCategories.id, id), eq(financeCategories.householdId, householdId)))
  revalidateBudget()
}

export async function addFinanceTransaction(input: TransactionInput) {
  const { user, householdId } = await getCurrentHousehold()
  const accountId = cleanText(input.accountId, 64, 'Contul')
  await assertOwned(financeAccounts, accountId, householdId, 'Contul')

  const categoryId = optionalText(input.categoryId, 64)
  if (categoryId) await assertOwned(financeCategories, categoryId, householdId, 'Categoria')

  await db.insert(financeTransactions).values({
    id: randomUUID(),
    householdId,
    userId: user.id,
    kind: parseChoice(input.kind, TRANSACTION_KINDS, 'Tipul tranzacției'),
    amount: String(parseAmount(input.amount, 'Suma')),
    occurredOn: parseDay(input.occurredOn),
    accountId,
    categoryId,
    merchant: optionalText(input.merchant, 80),
    paymentMethod: optionalText(input.paymentMethod, 40),
    description: optionalText(input.description, 160),
    recurring: Boolean(input.recurring),
  })
  revalidateBudget()
}

export async function deleteFinanceTransaction(id: string) {
  const { householdId } = await getCurrentHousehold()
  await db.delete(financeTransactions)
    .where(and(eq(financeTransactions.id, id), eq(financeTransactions.householdId, householdId)))
  revalidateBudget()
}

export async function saveFinanceMonthBudget(month: string, totalLimit: number | null) {
  const { householdId } = await getCurrentHousehold()
  const period = parseMonth(month)
  const limit = parseOptionalAmount(totalLimit, 'Bugetul lunii')
  const value = limit === null ? null : String(limit)

  const [existing] = await db.select({ id: financeBudgetMonths.id }).from(financeBudgetMonths)
    .where(and(eq(financeBudgetMonths.householdId, householdId), eq(financeBudgetMonths.month, period)))
    .limit(1)

  if (existing) {
    await db.update(financeBudgetMonths).set({ totalLimit: value })
      .where(eq(financeBudgetMonths.id, existing.id))
  } else {
    await db.insert(financeBudgetMonths).values({ id: randomUUID(), householdId, month: period, totalLimit: value })
  }
  revalidateBudget()
}
