import { and, desc, eq } from 'drizzle-orm'
import { db } from '@/lib/db'
import { financeAccounts, financeBudgetMonths, financeCategories, financeTransactions } from '@/lib/db/schema'

const HOUSEHOLD_TIME_ZONE = 'Europe/Bucharest'
const RECENT_TRANSACTION_LIMIT = 50

export function currentMonth(now = new Date()) {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: HOUSEHOLD_TIME_ZONE, year: 'numeric', month: '2-digit', day: '2-digit',
  }).format(now).slice(0, 7)
}

export function monthRange(month: string) {
  const [year, monthIndex] = month.split('-').map(Number)
  return {
    start: new Date(Date.UTC(year, monthIndex - 1, 1)),
    end: new Date(Date.UTC(year, monthIndex, 1)),
  }
}

function toNumber(value: string | null | undefined) {
  return Number(value ?? 0)
}

export async function getFinanceSnapshot(householdId: string, month: string) {
  const { start, end } = monthRange(month)

  const [accounts, categories, transactions, budgets] = await Promise.all([
    db.select().from(financeAccounts).where(eq(financeAccounts.householdId, householdId)).orderBy(financeAccounts.createdAt),
    db.select().from(financeCategories).where(eq(financeCategories.householdId, householdId)).orderBy(financeCategories.name),
    db.select().from(financeTransactions).where(eq(financeTransactions.householdId, householdId)).orderBy(desc(financeTransactions.occurredOn)),
    db.select().from(financeBudgetMonths).where(and(
      eq(financeBudgetMonths.householdId, householdId), eq(financeBudgetMonths.month, month),
    )).limit(1),
  ])

  const categoryNames = new Map(categories.map((category) => [category.id, category.name]))
  const accountNames = new Map(accounts.map((account) => [account.id, account.name]))

  const balanceByAccount = new Map<string, number>(
    accounts.map((account) => [account.id, toNumber(account.openingBalance)]),
  )
  for (const transaction of transactions) {
    if (!transaction.accountId || !balanceByAccount.has(transaction.accountId)) continue
    const signed = transaction.kind === 'income' ? toNumber(transaction.amount) : -toNumber(transaction.amount)
    balanceByAccount.set(transaction.accountId, (balanceByAccount.get(transaction.accountId) ?? 0) + signed)
  }

  const monthTransactions = transactions.filter((transaction) => {
    const occurredOn = transaction.occurredOn.getTime()
    return occurredOn >= start.getTime() && occurredOn < end.getTime()
  })

  const spentByCategory = new Map<string, number>()
  let income = 0
  let expense = 0
  for (const transaction of monthTransactions) {
    const amount = toNumber(transaction.amount)
    if (transaction.kind === 'income') {
      income += amount
      continue
    }
    expense += amount
    if (transaction.categoryId) {
      spentByCategory.set(transaction.categoryId, (spentByCategory.get(transaction.categoryId) ?? 0) + amount)
    }
  }

  const budget = budgets[0]

  return {
    month,
    accounts: accounts.map((account) => ({
      id: account.id,
      name: account.name,
      type: account.type,
      currency: account.currency,
      balance: balanceByAccount.get(account.id) ?? 0,
    })),
    categories: categories.map((category) => ({
      id: category.id,
      name: category.name,
      kind: category.kind,
      monthlyLimit: category.monthlyLimit === null ? null : toNumber(category.monthlyLimit),
      spent: spentByCategory.get(category.id) ?? 0,
    })),
    transactions: monthTransactions.slice(0, RECENT_TRANSACTION_LIMIT).map((transaction) => ({
      id: transaction.id,
      kind: transaction.kind,
      amount: toNumber(transaction.amount),
      occurredOn: transaction.occurredOn.toISOString(),
      accountName: transaction.accountId ? accountNames.get(transaction.accountId) ?? null : null,
      categoryName: transaction.categoryId ? categoryNames.get(transaction.categoryId) ?? null : null,
      merchant: transaction.merchant,
      description: transaction.description,
      paymentMethod: transaction.paymentMethod,
      recurring: transaction.recurring,
    })),
    totals: {
      income,
      expense,
      net: income - expense,
      budgetTotal: budget?.totalLimit == null ? null : toNumber(budget.totalLimit),
      accountsBalance: [...balanceByAccount.values()].reduce((sum, value) => sum + value, 0),
    },
  }
}

export type FinanceSnapshot = Awaited<ReturnType<typeof getFinanceSnapshot>>
