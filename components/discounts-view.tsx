'use client'

import { useMemo, useState } from 'react'
import { ArrowUpRight, BadgePercent, Search, Sparkles } from 'lucide-react'
import type { DiscountOfferFeed } from '@/lib/discount-offers'
import { filterDiscountOffers } from '@/lib/discount-offers'
import { searchBundledProducts } from '@/lib/bundled-product-search'

const money = new Intl.NumberFormat('ro-RO', { style: 'currency', currency: 'RON', maximumFractionDigits: 2 })
const date = new Intl.DateTimeFormat('ro-RO', { day: 'numeric', month: 'short' })

export function DiscountsView({ feed }: { feed: DiscountOfferFeed }) {
  const [query, setQuery] = useState('')
  const [minimumPercent, setMinimumPercent] = useState(50)
  const recommendations = useMemo(() => query.trim().length >= 3 ? searchBundledProducts(query).slice(0, 6) : [], [query])
  const deals = useMemo(() => filterDiscountOffers(feed.offers, { query, minimumPercent }), [feed.offers, query, minimumPercent])
  const todaysTop = feed.offers.slice(0, 5)

  return <section className="content-section discounts-view">
    <div className="section-heading"><div><p className="eyebrow">PREȚURI ȘI PROMOȚII</p><h1>Oferte</h1><p className="welcome-subtitle">Caută un produs și vezi reducerile confirmate la magazine.</p></div></div>
    <div className="discount-search panel">
      <label className="search-field"><Search size={17} /><input aria-label="Caută produse la reducere" placeholder="Caută bere, salam, cafea…" value={query} onChange={(event) => setQuery(event.target.value)} /></label>
      <div className="discount-filters"><span>Reducere minimă</span><div className="category-tabs" role="group" aria-label="Filtrează după reducerea minimă">{[0, 50, 60, 70].map((value) => <button key={value} className={`category-tab${minimumPercent === value ? ' selected' : ''}`} type="button" aria-pressed={minimumPercent === value} onClick={() => setMinimumPercent(value)}>{value ? `${value}%+` : 'Toate'}</button>)}</div></div>
      {recommendations.length > 0 && <div className="discount-recommendations"><span><Sparkles size={14} />Sugestii de produse</span><div>{recommendations.map((item) => <button key={`${item.name}-${item.brand}`} type="button" onClick={() => setQuery(item.brand ? `${item.brand} ${item.name}` : item.name)}>{item.brand ? `${item.brand} · ` : ''}{item.name}</button>)}</div></div>}
    </div>

    <div className="discount-section-heading"><div><span className="panel-kicker">CELE MAI MARI REDUCERI</span><h2>Top reduceri de astăzi</h2></div><span className="discount-count">{todaysTop.length} oferte</span></div>
    {todaysTop.length > 0 ? <div className="discount-grid">{todaysTop.map((offer) => <OfferCard key={offer.id} offer={offer} />)}</div> : <div className="discount-empty panel"><span className="discount-empty-icon"><BadgePercent size={20} /></span><strong>Nu sunt oferte verificate pentru astăzi</strong><p>{feed.status === 'unconfigured' ? 'Catalogul de reduceri nu este conectat încă. Ofertele apar aici numai când există o sursă autorizată cu prețuri verificate pe sucursală.' : 'Sursa de oferte nu a răspuns. Încearcă din nou mai târziu.'}</p></div>}

    <div className="discount-section-heading discount-results-heading"><div><span className="panel-kicker">CAUTĂ ȘI FILTREAZĂ</span><h2>{query ? `Rezultate pentru „${query}”` : `${minimumPercent || 'Toate'}${minimumPercent ? '%+' : ''} reducere`}</h2></div><span className="discount-count">{deals.length} {deals.length === 1 ? 'ofertă' : 'oferte'}</span></div>
    {deals.length > 0 ? <div className="discount-grid">{deals.map((offer) => <OfferCard key={`result-${offer.id}`} offer={offer} />)}</div> : <div className="discount-empty panel"><Search size={19} /><strong>{query ? 'Nu am găsit oferte care să corespundă' : 'Așteptăm oferte verificate'}</strong><p>{query ? 'Poți încerca alt nume sau poți alege un prag mai mic.' : 'Când conectăm o sursă de prețuri verificată, produsele reduse vor apărea aici.'}</p></div>}
    <p className="discount-disclaimer">Procentul se calculează din prețul vechi și cel actual trimise de sursă. Sunt afișate doar prețurile verificate la sucursala indicată, observate astăzi și în perioada de valabilitate. Verifică oferta în magazin înainte de cumpărare.</p>
  </section>
}

function OfferCard({ offer }: { offer: DiscountOfferFeed['offers'][number] }) {
  return <article className="discount-card panel"><div className="discount-card-top"><span className="discount-percent">-{offer.discountPercent}%</span><span className="discount-store">{offer.store}</span></div><h3>{offer.brand ? `${offer.brand} · ` : ''}{offer.name}</h3>{offer.quantity && <p className="discount-quantity">{offer.quantity}</p>}<div className="discount-price"><strong>{money.format(offer.currentPrice)}</strong><del>{money.format(offer.oldPrice)}</del></div><p className="discount-branch">{offer.branch}</p><div className="discount-card-footer"><span>Valabilă până la {date.format(new Date(offer.validUntil))}</span><a href={offer.sourceUrl} target="_blank" rel="noreferrer">Sursa <ArrowUpRight size={13} /></a></div></article>
}
