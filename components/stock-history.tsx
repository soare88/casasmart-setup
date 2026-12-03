import { ArrowDownRight, ArrowUpRight } from 'lucide-react'
import { formatEventDate } from '@/lib/stock'

export type StockEvent = {
  id: string
  itemName: string
  delta: number
  reason: string
  createdAt: Date | string
}

export function StockHistory({ events }: { events: StockEvent[] }) {
  if (!events.length) {
    return <p className="history-empty">Încă nu există modificări de stoc. Consumul și cumpărăturile apar aici.</p>
  }

  return (
    <ol className="history-list">
      {events.map((event) => {
        const increased = event.delta > 0
        const Icon = increased ? ArrowUpRight : ArrowDownRight
        return (
          <li className="history-row" key={event.id}>
            <span className={`history-icon ${increased ? 'is-up' : 'is-down'}`}><Icon size={15} aria-hidden="true" /></span>
            <span className="history-copy">
              <strong>{event.itemName}</strong>
              <small>{event.reason} · {formatEventDate(event.createdAt)}</small>
            </span>
            <span className="history-delta">{increased ? '+' : ''}{event.delta}</span>
          </li>
        )
      })}
    </ol>
  )
}
