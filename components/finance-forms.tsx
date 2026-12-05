'use client'

import type { FormEvent } from 'react'
import { addFinanceTransaction, createFinanceAccount, createFinanceCategory, saveFinanceMonthBudget } from '@/app/actions/budget'
import type { FinanceSnapshot } from '@/lib/finance'

type Run = (action: () => Promise<unknown>) => void

type FinanceFormsProps = { finance: FinanceSnapshot; run: Run; disabled: boolean }

const accountTypes = [
  { value: 'bank', label: 'Bancă' },
  { value: 'cash', label: 'Numerar' },
  { value: 'card', label: 'Card' },
  { value: 'savings', label: 'Economii' },
  { value: 'other', label: 'Altul' },
]

export function FinanceForms({ finance, run, disabled }: FinanceFormsProps) {
  return (
    <div className="finance-forms">
      <BudgetLimitForm month={finance.month} currentLimit={finance.totals.budgetTotal} run={run} disabled={disabled} />
      <TransactionForm finance={finance} run={run} disabled={disabled} />
      <AccountForm run={run} disabled={disabled} />
      <CategoryForm run={run} disabled={disabled} />
    </div>
  )
}

function BudgetLimitForm({ month, currentLimit, run, disabled }: { month: string; currentLimit: number | null } & Omit<FinanceFormsProps, 'finance'>) {
  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const raw = String(new FormData(event.currentTarget).get('totalLimit') ?? '').trim()
    run(() => saveFinanceMonthBudget(month, raw === '' ? null : Number(raw)))
  }

  return (
    <form className="panel finance-form" onSubmit={handleSubmit}>
      <h2>Bugetul lunii</h2>
      <label htmlFor="finance-budget-total">Limită totală (RON)</label>
      <input id="finance-budget-total" name="totalLimit" type="number" min="0" step="0.01" defaultValue={currentLimit ?? ''} />
      <button type="submit" disabled={disabled}>Salvează bugetul</button>
    </form>
  )
}

function TransactionForm({ finance, run, disabled }: FinanceFormsProps) {
  const hasAccounts = finance.accounts.length > 0

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = event.currentTarget
    const data = new FormData(form)
    const categoryId = String(data.get('categoryId') ?? '')
    run(async () => {
      await addFinanceTransaction({
        kind: String(data.get('kind') ?? 'expense'),
        amount: Number(data.get('amount')),
        occurredOn: String(data.get('occurredOn') ?? ''),
        accountId: String(data.get('accountId') ?? ''),
        categoryId: categoryId || null,
        merchant: String(data.get('merchant') ?? ''),
        description: String(data.get('description') ?? ''),
        recurring: data.get('recurring') === 'on',
      })
      form.reset()
    })
  }

  return (
    <form className="panel finance-form" onSubmit={handleSubmit}>
      <h2>Adaugă tranzacție</h2>
      {!hasAccounts && <p className="finance-empty">Adaugă mai întâi un cont.</p>}
      <div className="finance-form-grid">
        <div>
          <label htmlFor="finance-tx-kind">Tip</label>
          <select id="finance-tx-kind" name="kind" defaultValue="expense">
            <option value="expense">Cheltuială</option>
            <option value="income">Venit</option>
          </select>
        </div>
        <div>
          <label htmlFor="finance-tx-amount">Suma (RON)</label>
          <input id="finance-tx-amount" name="amount" type="number" min="0.01" step="0.01" required />
        </div>
        <div>
          <label htmlFor="finance-tx-date">Data</label>
          <input id="finance-tx-date" name="occurredOn" type="date" defaultValue={`${finance.month}-01`} required />
        </div>
        <div>
          <label htmlFor="finance-tx-account">Cont</label>
          <select id="finance-tx-account" name="accountId" required disabled={!hasAccounts}>
            {finance.accounts.map((account) => (
              <option key={account.id} value={account.id}>{account.name}</option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="finance-tx-category">Categorie</label>
          <select id="finance-tx-category" name="categoryId" defaultValue="">
            <option value="">Fără categorie</option>
            {finance.categories.map((category) => (
              <option key={category.id} value={category.id}>{category.name}</option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="finance-tx-merchant">Magazin sau plătitor</label>
          <input id="finance-tx-merchant" name="merchant" type="text" maxLength={80} />
        </div>
        <div className="finance-form-wide">
          <label htmlFor="finance-tx-description">Descriere</label>
          <input id="finance-tx-description" name="description" type="text" maxLength={160} />
        </div>
      </div>
      <label className="finance-checkbox">
        <input name="recurring" type="checkbox" /> Se repetă în fiecare lună
      </label>
      <button type="submit" disabled={disabled || !hasAccounts}>Salvează tranzacția</button>
    </form>
  )
}

function AccountForm({ run, disabled }: Omit<FinanceFormsProps, 'finance'>) {
  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = event.currentTarget
    const data = new FormData(form)
    run(async () => {
      await createFinanceAccount({
        name: String(data.get('name') ?? ''),
        type: String(data.get('type') ?? 'bank'),
        openingBalance: Number(data.get('openingBalance') || 0),
      })
      form.reset()
    })
  }

  return (
    <form className="panel finance-form" onSubmit={handleSubmit}>
      <h2>Cont nou</h2>
      <label htmlFor="finance-account-name">Nume</label>
      <input id="finance-account-name" name="name" type="text" maxLength={60} required />
      <label htmlFor="finance-account-type">Tip</label>
      <select id="finance-account-type" name="type" defaultValue="bank">
        {accountTypes.map((type) => <option key={type.value} value={type.value}>{type.label}</option>)}
      </select>
      <label htmlFor="finance-account-opening">Sold inițial (RON)</label>
      <input id="finance-account-opening" name="openingBalance" type="number" step="0.01" defaultValue="0" />
      <button type="submit" disabled={disabled}>Adaugă contul</button>
    </form>
  )
}

function CategoryForm({ run, disabled }: Omit<FinanceFormsProps, 'finance'>) {
  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = event.currentTarget
    const data = new FormData(form)
    const rawLimit = String(data.get('monthlyLimit') ?? '').trim()
    run(async () => {
      await createFinanceCategory({
        name: String(data.get('name') ?? ''),
        kind: String(data.get('kind') ?? 'expense'),
        monthlyLimit: rawLimit === '' ? null : Number(rawLimit),
      })
      form.reset()
    })
  }

  return (
    <form className="panel finance-form" onSubmit={handleSubmit}>
      <h2>Categorie nouă</h2>
      <label htmlFor="finance-category-name">Nume</label>
      <input id="finance-category-name" name="name" type="text" maxLength={40} required />
      <label htmlFor="finance-category-kind">Tip</label>
      <select id="finance-category-kind" name="kind" defaultValue="expense">
        <option value="expense">Cheltuială</option>
        <option value="income">Venit</option>
      </select>
      <label htmlFor="finance-category-limit">Limită lunară (RON, opțional)</label>
      <input id="finance-category-limit" name="monthlyLimit" type="number" min="0" step="0.01" />
      <button type="submit" disabled={disabled}>Adaugă categoria</button>
    </form>
  )
}
