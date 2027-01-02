'use client'

import { useEffect, useMemo, useState } from 'react'
import { ArrowUpRight, BadgePercent, Search, Sparkles } from 'lucide-react'
import { getDiscountOffers, saveDiscountHomeLocation, searchProductsByName, setDiscountSearchRadius } from '@/app/actions/casasmart'
import type { DiscountOfferFeed } from '@/lib/discount-offers'
import { filterDiscountOffers, isDiscountOfferUpcoming } from '@/lib/discount-offers'


const money = new Intl.NumberFormat('ro-RO', { style: 'currency', currency: 'RON', maximumFractionDigits: 2 })
const date = new Intl.DateTimeFormat('ro-RO', { day: 'numeric', month: 'short' })
const futureDate = new Intl.DateTimeFormat('ro-RO', { weekday: 'long', day: 'numeric', month: 'long' })

export function DiscountsView({ feed }: { feed: DiscountOfferFeed }) {
  const [query, setQuery] = useState('')
  const [minimumPercent, setMinimumPercent] = useState(50)
  const [currentFeed, setCurrentFeed] = useState(feed)
  const [locationBusy, setLocationBusy] = useState(false)
  const [locationError, setLocationError] = useState('')
  const [recommendations, setRecommendations] = useState<Awaited<ReturnType<typeof searchProductsByName>>>([])
  const deals = useMemo(() => filterDiscountOffers(currentFeed.offers, { query, minimumPercent }), [currentFeed.offers, query, minimumPercent])
  const todaysTop = currentFeed.offers.slice(0, 5)

  useEffect(() => {
    const text = query.trim()
    if (text.length < 3) { setRecommendations([]); return }
    let cancelled = false
    const timer = setTimeout(() => {
      void searchProductsByName(text)
        .then(matches => { if (!cancelled) setRecommendations(matches.slice(0, 6)) })
        .catch(() => { if (!cancelled) setRecommendations([]) })
    }, 300)
    return () => { cancelled = true; clearTimeout(timer) }
  }, [query])
  const todaysTop = currentFeed.offers.filter(offer => !isDiscountOfferUpcoming(offer)).slice(0, 5)

  async function refreshOffers() {
    setLocationBusy(true)
    setLocationError('')
    try { setCurrentFeed(await getDiscountOffers()) }
    catch { setLocationError('Nu am putut actualiza ofertele. Încearcă din nou.') }
    finally { setLocationBusy(false) }
  }

  function chooseHomeLocation() {
    setLocationError('')
    if (!navigator.geolocation) { setLocationError('Acest browser nu oferă acces la locație.'); return }
    setLocationBusy(true)
    navigator.geolocation.getCurrentPosition(async ({ coords }) => {
      try {
        await saveDiscountHomeLocation(coords.latitude, coords.longitude)
        setCurrentFeed(await getDiscountOffers())
      } catch { setLocationError('Nu am putut salva locația casei.') }
      finally { setLocationBusy(false) }
    }, (error) => {
      setLocationBusy(false)
      setLocationError(error.code === error.PERMISSION_DENIED
        ? 'Permite accesul la locație în setările browserului și încearcă din nou.'
        : 'Nu am putut determina locația. Încearcă din nou când ești acasă.')
    }, { enableHighAccuracy: false, timeout: 12000, maximumAge: 0 })
  }

  async function chooseRadius(radius: number) {
    setLocationBusy(true)
    setLocationError('')
    try {
      await setDiscountSearchRadius(radius)
      setCurrentFeed(await getDiscountOffers())
    } catch { setLocationError('Nu am putut salva raza selectată.') }
    finally { setLocationBusy(false) }
  }

  return <section className="content-section discounts-view">
    <div className="section-heading"><div><p className="eyebrow">PREȚURI ȘI PROMOȚII</p><h1>Oferte</h1><p className="welcome-subtitle">Caută un produs și vezi reducerile confirmate la magazine.</p></div></div>
    <div className="discount-search panel">
      <label className="search-field"><Search size={17} /><input aria-label="Caută produse la reducere" placeholder="Caută bere, salam, cafea…" value={query} onChange={(event) => setQuery(event.target.value)} /></label>
      <div className="discount-filters"><span>Reducere minimă</span><div className="category-tabs" role="group" aria-label="Filtrează după reducerea minimă">{[0, 50, 60, 70].map((value) => <button key={value} className={`category-tab${minimumPercent === value ? ' selected' : ''}`} type="button" aria-pressed={minimumPercent === value} onClick={() => setMinimumPercent(value)}>{value ? `${value}%+` : 'Toate'}</button>)}</div></div>
      <div className="discount-location"><div><strong>Magazine în apropiere</strong><small>{currentFeed.hasHomeLocation ? 'Raza măsurată de la locația casei, salvată pentru gospodărie.' : 'Setează locația când ești acasă pentru a găsi sucursalele din jur.'}</small></div><button className="button button-outline" type="button" onClick={chooseHomeLocation} disabled={locationBusy}>{locationBusy ? 'Se actualizează…' : currentFeed.hasHomeLocation ? 'Actualizează locația casei' : 'Setează locația casei'}</button></div>
      <p className="discount-privacy-note">CasaSmart salvează coordonatele pentru gospodărie. Dacă este configurată o sursă de oferte, coordonatele și raza sunt trimise acelei surse ca să caute magazine apropiate. Dacă refuzi permisiunea, ofertele din apropiere rămân dezactivate.</p>
      {currentFeed.hasHomeLocation && <div className="discount-filters"><span>Rază</span><div className="category-tabs" role="group" aria-label="Raza magazinelor din apropiere">{[1, 3, 5, 10, 20, 50].map((value) => <button key={value} className={`category-tab${currentFeed.radiusKm === value ? ' selected' : ''}`} type="button" aria-pressed={currentFeed.radiusKm === value} onClick={() => void chooseRadius(value)} disabled={locationBusy}>{value} km</button>)}</div></div>}
      {locationError && <p className="discount-location-error" role="alert">{locationError}</p>}
      {recommendations.length > 0 && <div className="discount-recommendations"><span><Sparkles size={14} />Sugestii de produse</span><div>{recommendations.map((item) => <button key={`${item.name}-${item.brand}`} type="button" onClick={() => setQuery(item.brand ? `${item.brand} ${item.name}` : item.name)}>{item.brand ? `${item.brand} · ` : ''}{item.name}</button>)}</div></div>}
    </div>

    <div className="discount-section-heading"><div><span className="panel-kicker">CELE MAI MARI REDUCERI</span><h2>Top reduceri de astăzi</h2></div><span className="discount-count">{todaysTop.length} oferte</span></div>
    {todaysTop.length > 0 ? <div className="discount-grid">{todaysTop.map((offer) => <OfferCard key={offer.id} offer={offer} />)}</div> : <div className="discount-empty panel"><span className="discount-empty-icon"><BadgePercent size={20} /></span><strong>{currentFeed.status === 'needs-location' ? 'Alege locația casei ca să căutăm în jurul ei' : currentFeed.offers.some(offer => isDiscountOfferUpcoming(offer)) ? 'Nu sunt reduceri active astăzi' : 'Nu sunt oferte verificate pentru astăzi'}</strong><p>{currentFeed.status === 'needs-location' ? 'Apasă „Setează locația casei” și permite locația browserului când ești acasă.' : currentFeed.status === 'unconfigured' ? 'Catalogul de reduceri nu este conectat încă. Ofertele apar aici numai când există o sursă autorizată cu prețuri verificate pe sucursală.' : currentFeed.offers.some(offer => isDiscountOfferUpcoming(offer)) ? 'Ofertele care urmează să înceapă apar în lista de căutare de mai jos, cu data de început și sursa catalogului.' : 'Sursa de oferte nu a răspuns. Încearcă din nou mai târziu.'}</p>{currentFeed.status === 'unavailable' && <button className="button button-outline" type="button" onClick={() => void refreshOffers()} disabled={locationBusy}>Încearcă din nou</button>}</div>}

    <div className="discount-section-heading discount-results-heading"><div><span className="panel-kicker">CAUTĂ ȘI FILTREAZĂ</span><h2>{query ? `Rezultate pentru „${query}”` : `${minimumPercent || 'Toate'}${minimumPercent ? '%+' : ''} reducere`}</h2></div><span className="discount-count">{deals.length} {deals.length === 1 ? 'ofertă' : 'oferte'}</span></div>
    {deals.length > 0 ? <div className="discount-grid">{deals.map((offer) => <OfferCard key={`result-${offer.id}`} offer={offer} />)}</div> : <div className="discount-empty panel"><Search size={19} /><strong>{query ? 'Nu am găsit oferte care să corespundă' : 'Așteptăm oferte verificate'}</strong><p>{query ? 'Poți încerca alt nume sau poți alege un prag mai mic.' : 'Când conectăm o sursă de prețuri verificată, produsele reduse vor apărea aici.'}</p></div>}
    <p className="discount-disclaimer">Procentul se calculează din prețul vechi și cel actual trimise de sursă. Sunt afișate doar prețurile verificate la sucursala indicată, observate astăzi și în perioada de valabilitate. Verifică oferta în magazin înainte de cumpărare.</p>
  </section>
}

function OfferCard({ offer }: { offer: DiscountOfferFeed['offers'][number] }) {
  return <article className="discount-card panel"><div className="discount-card-top"><span className="discount-percent">-{offer.discountPercent}%</span><span className="discount-store">{offer.store}</span></div><h3>{offer.brand ? `${offer.brand} · ` : ''}{offer.name}</h3>{offer.quantity && <p className="discount-quantity">{offer.quantity}</p>}<div className="discount-price"><strong>{money.format(offer.currentPrice)}</strong><del>{money.format(offer.oldPrice)}</del></div><p className="discount-branch">{offer.branch} · {offer.distanceKm.toLocaleString('ro-RO', { maximumFractionDigits: 1 })} km</p><div className="discount-card-footer"><span>{isDiscountOfferUpcoming(offer) ? `Începe ${futureDate.format(new Date(offer.validFrom))}` : `Valabilă până la ${date.format(new Date(offer.validUntil))}`}</span><a href={offer.sourceUrl} target="_blank" rel="noreferrer">Conform cu {offer.sourceLabel} <ArrowUpRight size={13} /></a></div></article>
}
