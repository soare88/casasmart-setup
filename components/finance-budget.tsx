'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { Trash2 } from 'lucide-react'
import { deleteFinanceTransaction } from '@/app/actions/budget'
import { FinanceForms } from '@/components/finance-forms'
import type { FinanceSnapshot } from '@/lib/finance'
import '@/app/finance.css'

const money = new Intl.NumberFormat('ro-RO', { style: 'currency', currency: 'RON' })
const dayFormat = new Intl.DateTimeFormat('ro-RO', { day: 'numeric', month: 'short', timeZone: 'Europe/Bucharest' })

const accountTypeLabels: Record<string, string> = {
  cash: 'Numerar', bank: 'Bancă', card: 'Card', savings: 'Economii', other: 'Altul',
}

function monthTitle(month: string) {
  return new Date(`${month}-01T12:00:00Z`).toLocaleDateString('ro-RO', { month: 'long', year: 'numeric', timeZone: 'UTC' })
}

function usagePercent(spent: number, limit: number) {
  if (limit <= 0) return 100
  return Math.min(100, Math.round((spent / limit) * 100))
}

export function FinanceBudgetView({ finance }: { finance: FinanceSnapshot }) {
  const router = useRouter()
  const [error, setError] = useState('')
  const [isPending, startTransition] = useTransition()
  const { totals } = finance

  function run(action: () => Promise<unknown>) {
    setError('')
    startTransition(async () => {
      try {
        await action()
        router.refresh()
      } catch (caught) {
        setError(caught instanceof Error ? caught.message : 'A apărut o eroare. Încearcă din nou.')
      }
    })
  }

  return (
    <section className="content-section finance" aria-labelledby="finance-title">
      <div className="section-heading">
        <div>
          <p className="eyebrow">BUGETUL LUNII {monthTitle(finance.month).toLocaleUpperCase('ro-RO')}</p>
          <h1 id="finance-title">Finanțe</h1>
          <p className="welcome-subtitle">Conturi, cheltuieli și limite pentru casa ta.</p>
        </div>
      </div>

      {error && <p role="alert" className="finance-error">{error}</p>}

      <dl className="finance-summary">
        <SummaryItem label="Venituri" value={money.format(totals.income)} />
        <SummaryItem label="Cheltuieli" value={money.format(totals.expense)} />
        <SummaryItem label="Diferență" value={money.format(totals.net)} tone={totals.net < 0 ? 'danger' : 'positive'} />
        <SummaryItem label="Sold conturi" value={money.format(totals.accountsBalance)} />
      </dl>

      <div className="finance-grid">
        <article className="panel finance-panel">
          <h2>Buget lunar</h2>
          {totals.budgetTotal === null ? (
            <p className="finance-empty">Nu ai setat încă bugetul pentru această lună.</p>
          ) : (
            <>
              <p className="finance-amount">
                {money.format(totals.expense)} din {money.format(totals.budgetTotal)}
              </p>
              <Meter label="Cheltuit din bugetul lunar" value={usagePercent(totals.expense, totals.budgetTotal)} />
            </>
          )}
        </article>

        <article className="panel finance-panel">
          <h2>Categorii</h2>
          {finance.categories.length === 0 ? (
            <p className="finance-empty">Adaugă categorii pentru a urmări cheltuielile.</p>
          ) : (
            <ul className="finance-list">
              {finance.categories.map((category) => (
                <li key={category.id} className="finance-row">
                  <div className="finance-row-main">
                    <span>{category.name}</span>
                    <span className="finance-meta">
                      {money.format(category.spent)}
                      {category.monthlyLimit !== null && ` din ${money.format(category.monthlyLimit)}`}
                    </span>
                  </div>
                  {category.monthlyLimit !== null && (
                    <Meter label={`Limită ${category.name}`} value={usagePercent(category.spent, category.monthlyLimit)} />
                  )}
                </li>
              ))}
            </ul>
          )}
        </article>

        <article className="panel finance-panel finance-panel-wide">
          <h2>Tranzacții în această lună</h2>
          {finance.transactions.length === 0 ? (
            <p className="finance-empty">Nu există tranzacții în această lună.</p>
          ) : (
            <ul className="finance-list">
              {finance.transactions.map((transaction) => (
                <li key={transaction.id} className="finance-row">
                  <div className="finance-row-main">
                    <span>{transaction.description || transaction.merchant || transaction.categoryName || 'Tranzacție'}</span>
                    <span className={transaction.kind === 'income' ? 'finance-amount-income' : 'finance-amount-expense'}>
                      {transaction.kind === 'income' ? '+' : '-'}{money.format(transaction.amount)}
                    </span>
                  </div>
                  <div className="finance-row-main">
                    <span className="finance-meta">
                      {dayFormat.format(new Date(transaction.occurredOn))}
                      {transaction.accountName && ` · ${transaction.accountName}`}
                      {transaction.categoryName && ` · ${transaction.categoryName}`}
                    </span>
                    <button
                      type="button"
                      className="finance-icon-button"
                      aria-label="Șterge tranzacția"
                      disabled={isPending}
                      onClick={() => run(() => deleteFinanceTransaction(transaction.id))}
                    >
                      <Trash2 size={15} aria-hidden="true" />
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </article>

        <article className="panel finance-panel">
          <h2>Conturi</h2>
          {finance.accounts.length === 0 ? (
            <p className="finance-empty">Adaugă un cont pentru numerar, bancă sau card.</p>
          ) : (
            <ul className="finance-list">
              {finance.accounts.map((account) => (
                <li key={account.id} className="finance-row">
                  <div className="finance-row-main">
                    <span>{account.name}</span>
                    <span className="finance-meta">{accountTypeLabels[account.type] ?? account.type}</span>
                  </div>
                  <p className="finance-amount">{money.format(account.balance)}</p>
                </li>
              ))}
            </ul>
          )}
        </article>
      </div>

      <FinanceForms finance={finance} run={run} disabled={isPending} />
    </section>
  )
}

function SummaryItem({ label, value, tone }: { label: string; value: string; tone?: 'danger' | 'positive' }) {
  return (
    <div className="summary-card finance-stat">
      <dt>{label}</dt>
      <dd className={tone ? `finance-stat-value finance-stat-${tone}` : 'finance-stat-value'}>{value}</dd>
    </div>
  )
}

function Meter({ label, value }: { label: string; value: number }) {
  return (
    <div
      className="finance-meter"
      role="meter"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={value}
      aria-valuetext={`${value}%`}
    >
      <span style={{ width: `${value}%` }} className={value >= 100 ? 'finance-meter-fill finance-meter-over' : 'finance-meter-fill'} />
    </div>
  )
}
