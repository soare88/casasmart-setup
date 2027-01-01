'use client'

import { FamilyBudget } from '@/components/family-budget'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import {
  ArrowRight, Bell, Boxes, Camera, Check, ChevronDown, CircleAlert, ClipboardList, Copy,
  House, Leaf, LogOut, Minus, Package, Plus, Search, ShoppingBasket, Sparkles,
  Trash2, UsersRound, Wallet, X, Share2, FileText, Car, Percent, Palette, Settings2,
} from 'lucide-react'
import {
  addInventoryItem, addPantryStarterPack, addShoppingItem, consumeInventoryItem, createHouseholdInvite, lookupProductByBarcode,
  deleteInventoryItem, deleteShoppingItem, getDashboardData, toggleShoppingItem,
  addUtilityBill, deleteUtilityBill, getUtilityBills, markUtilityBillPaid, getUtilityBillReferenceAvailability, setUtilityBillReference, updateUtilityBill, getUtilityPaymentQuote, startUtilityPayment, checkUtilityPayment, searchProductsByName,
  addHouseholdCategory, removeHouseholdCategory, setUserAccent, setUserFontScale,
} from '@/app/actions/casasmart'
import { authClient } from '@/lib/auth-client'
import { UtilityBankTransfer } from '@/components/utility-bank-transfer'
import { GuestImportNotice } from '@/components/guest-import-notice'
import { searchBundledProducts, findBundledProduct } from '@/lib/bundled-product-search'
import { BarcodeScannerDialog } from '@/components/barcode-scanner-dialog'
import { UtilityBillTextImport } from '@/components/utility-bill-text-import'
import { VehiclesView } from '@/components/vehicles-view'
import { UtilityOperatorInbox } from '@/components/utility-operator-inbox'
import { DiscountsView } from '@/components/discounts-view'
import type { DiscountOfferFeed } from '@/lib/discount-offers'
import { SessionRefresh } from '@/components/session-refresh'
import type { parseUtilityBillText } from '@/lib/utility-bill-text.mjs'
import { accentColors, defaultInventoryCategories, fontScaleOptions } from '@/lib/household-customization'

type DashboardData = Awaited<ReturnType<typeof getDashboardData>>
type InventoryItem = DashboardData['inventory'][number]
type ShoppingItem = DashboardData['shopping'][number]
type View = 'overview' | 'inventory' | 'shopping' | 'budget' | 'discounts' | 'utilities' | 'auto' | 'settings'
type UtilityBill = Awaited<ReturnType<typeof getUtilityBills>>[number]

const categoryIcons: Record<string, typeof Package> = {
  Alimente: Leaf,
  Curățenie: Sparkles,
  Igienă: Package,
  Bucătărie: ShoppingBasket,
  Casă: House,
}
const money = new Intl.NumberFormat('ro-RO', { style: 'currency', currency: 'RON', maximumFractionDigits: 0 })

export function CasaSmartApp({ initialData, initialView = 'overview', initialUtilityBills = [], initialDiscountOffers = { offers: [], status: 'unconfigured', updatedAt: null, radiusKm: 5, hasHomeLocation: false } }: { initialData: DashboardData; initialView?: View; initialUtilityBills?: UtilityBill[]; initialDiscountOffers?: DiscountOfferFeed }) {
  const router = useRouter()
  const [data, setData] = useState(initialData)
  const [view, setView] = useState<View>(initialView)
  const [category, setCategory] = useState('Toate')
  const [query, setQuery] = useState('')
  const [modal, setModal] = useState<'inventory' | 'shopping' | 'invite' | null>(null)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [inviteLink, setInviteLink] = useState('')
  const [barcode, setBarcode] = useState('')
  const [productName, setProductName] = useState('')
  const [productCategory, setProductCategory] = useState('Alimente')
  const [productDetails, setProductDetails] = useState<Awaited<ReturnType<typeof lookupProductByBarcode>>>(null)
  const [productPhoto, setProductPhoto] = useState('')
  const [photoMessage, setPhotoMessage] = useState('')
  const [barcodeMessage, setBarcodeMessage] = useState('')
  const [scannerOpen, setScannerOpen] = useState(false)
  const [catalogMatches, setCatalogMatches] = useState<Awaited<ReturnType<typeof searchProductsByName>>>([])
  const [catalogSearchBusy, setCatalogSearchBusy] = useState(false)
  const [newCategory, setNewCategory] = useState('')

  useEffect(() => {
    const query = productName.trim()
    if (modal !== 'inventory' || query.length < 3) {
      setCatalogMatches([])
      setCatalogSearchBusy(false)
      return
    }

    let cancelled = false
    const timer = setTimeout(() => {
      setCatalogSearchBusy(true)
      void searchProductsByName(query)
        .then((matches) => { if (!cancelled) setCatalogMatches(matches) })
        .catch(() => { if (!cancelled) setCatalogMatches([]) })
        .finally(() => { if (!cancelled) setCatalogSearchBusy(false) })
    }, 300)

    return () => {
      cancelled = true
      clearTimeout(timer)
    }
  }, [modal, productName])

  const visibleCatalogMatches = useMemo(() => {
    if (catalogMatches.length || productName.trim().length < 3) return catalogMatches
    return searchBundledProducts(productName)
  }, [catalogMatches, productName])

  const lowStock = useMemo(() => data.inventory.filter((item) => item.quantity <= item.minimum), [data.inventory])
  const estimatedTotal = data.shopping.filter((item) => !item.checked).reduce((sum, item) => sum + (item.estimatedPrice ?? 0) * item.quantity, 0)
  const filteredInventory = data.inventory.filter((item) =>
    (category === 'Toate' || item.category === category) && item.name.toLowerCase().includes(query.toLowerCase()),
  )
  const openShopping = data.shopping.filter((item) => !item.checked)
  const completeShopping = data.shopping.filter((item) => item.checked)
  const categories = data.customization?.categories ?? [...defaultInventoryCategories]
  const accent = accentColors.find(color => color.id === data.customization?.accentId) ?? accentColors[0]
  const fontScale = data.customization?.fontScale ?? 1

  async function refresh() {
    const nextData = await getDashboardData()
    setData(nextData)
    if (category !== 'Toate' && !nextData.customization.categories.includes(category)) setCategory('Toate')
  }

  async function runAction(action: () => Promise<unknown>, successText?: string) {
    setBusy(true)
    setMessage('')
    try {
      await action()
      await refresh()
      if (successText) setMessage(successText)
      return true
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'A apărut o eroare. Încearcă din nou.')
      return false
    } finally {
      setBusy(false)
    }
  }

  async function handleBarcodeDetected(value: string) {
    const code = value.replace(/\D/g, '').slice(0, 80)
    setBarcode(code || value.slice(0, 80))
    setScannerOpen(false)
    setProductDetails(null)
    setBarcodeMessage('Cod scanat. Caut în baza CasaSmart și în catalogul online…')
    if (!code) {
      setBarcodeMessage('Cod scanat. Completează numele produsului.')
      return
    }
    try {
      const match = await lookupProductByBarcode(code)
      if (match) {
        setProductDetails(match)
        setProductName(match.name)
        setProductCategory(match.category)
        setBarcodeMessage('Am găsit produsul în catalog.')
      } else {
        setBarcodeMessage('Nu am găsit produsul după cod. Completează numele pentru a căuta în catalogul CasaSmart.')
      }
    } catch {
      const local = findBundledProduct(code)
      if (local) {
        setProductDetails(local)
        setProductName(local.name)
        setProductCategory(local.category)
        setBarcodeMessage('Am găsit produsul în catalogul inclus în aplicație.')
      } else setBarcodeMessage('Căutarea online nu a reușit; poți completa numele și căuta în catalogul CasaSmart.')
    }
  }

  async function handlePhotoChange(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0]
    if (!file) return
    setPhotoMessage('')
    setProductPhoto('')
    try {
      const compressed = await compressProductPhoto(file)
      setProductPhoto(compressed)
      setPhotoMessage('Fotografia va fi păstrată împreună cu produsul.')
    } catch (error) {
      setPhotoMessage(error instanceof Error ? error.message : 'Nu am putut pregăti fotografia.')
    }
  }

  async function submitInventory(formData: FormData) {
    const payload = {
      name: String(formData.get('name') ?? ''),
      category: String(formData.get('category') ?? 'Alimente'),
      quantity: Number(formData.get('quantity') ?? 1),
      minimum: Number(formData.get('minimum') ?? 1),
      unit: String(formData.get('unit') ?? 'buc'),
      barcode: String(formData.get('barcode') ?? ''),
      photo: String(formData.get('photo') ?? ''),
    }
    if (await runAction(() => addInventoryItem(payload), 'Produsul a fost adăugat în inventar.')) {
      setModal(null)
      setProductName('')
      setProductCategory('Alimente')
      setProductDetails(null)
      setBarcode('')
      setProductPhoto('')
      setBarcodeMessage('')
      setPhotoMessage('')
    }
  }

  async function submitShopping(formData: FormData) {
    const payload = {
      name: String(formData.get('name') ?? ''),
      quantity: Number(formData.get('quantity') ?? 1),
      unit: String(formData.get('unit') ?? 'buc'),
      estimatedPrice: formData.get('price') ? Number(formData.get('price')) : null,
    }
    if (await runAction(() => addShoppingItem(payload), 'Produsul a fost adăugat pe listă.')) setModal(null)
  }

  async function handleInvite() {
    setBusy(true)
    setMessage('')
    try {
      const link = await createHouseholdInvite()
      if (!link) { router.push('/sign-in?next=%2F'); return }
      setInviteLink(link)
      setModal('invite')
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Nu am putut crea invitația.')
    } finally {
      setBusy(false)
    }
  }

  async function copyInvite() {
    try {
      await navigator.clipboard.writeText(inviteLink)
      setMessage('Linkul de invitație a fost copiat.')
    } catch {
      setMessage('Selectează și copiază linkul de mai sus.')
    }
  }

  async function shareInvite() {
    if (!inviteLink) return
    const text = `Te invit să te alături gospodăriei noastre CasaSmart: ${inviteLink}`
    if (!navigator.share) {
      await copyInvite()
      return
    }
    try {
      await navigator.share({ title: 'Invitație CasaSmart', text, url: inviteLink })
      setMessage('Meniul de distribuire s-a închis.')
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return
      setMessage('Nu am putut deschide meniul de distribuire. Poți alege una dintre opțiuni sau să copiezi linkul.')
    }
  }

  async function signOut() {
    await authClient.signOut()
    router.push('/sign-in')
    router.refresh()
  }

  const firstName = data.user.name.split(' ')[0] || 'bine ai venit'

  return (
    <div className="app-shell" style={{ '--green': accent.color, '--green-dark': accent.dark, '--green-soft': accent.soft, '--ring-color': accent.ring, '--app-font-scale': fontScale } as React.CSSProperties}>
      {!data.user.id.startsWith('guest:') && <SessionRefresh />}
      <aside className="sidebar">
        <a className="brand" href="/" aria-label="CasaSmart, pagina principală">
          <span className="brand-mark"><span /></span><span>casa<span className="brand-accent">smart</span></span>
        </a>
        <div className="home-switcher">
          <span className="home-icon"><House size={18} /></span>
          <span className="home-switcher-text"><strong>{data.household.name}</strong><small>{data.household.members} {data.household.members === 1 ? 'membru' : 'membri'}</small></span>
          <ChevronDown size={16} aria-hidden="true" />
        </div>
        <p className="nav-label">MENIU</p>
        <nav className="main-nav" aria-label="Navigare principală">
          <NavButton icon={House} label="Prezentare" active={view === 'overview'} onClick={() => setView('overview')} />
          <NavButton icon={Boxes} label="Inventar" count={data.inventory.length} active={view === 'inventory'} onClick={() => setView('inventory')} />
          <NavButton icon={ShoppingBasket} label="Cumpărături" count={openShopping.length} active={view === 'shopping'} onClick={() => setView('shopping')} />
          <NavButton icon={Wallet} label="Buget" active={view === 'budget'} onClick={() => setView('budget')} />
          <NavButton icon={Percent} label="Oferte" active={view === 'discounts'} onClick={() => setView('discounts')} />
          <NavButton icon={FileText} label="Utilități" active={view === 'utilities'} onClick={() => router.push('/utilities')} />
          <NavButton icon={Car} label="Auto" active={view === 'auto'} onClick={() => router.push('/auto')} />
          <NavButton icon={Settings2} label="Personalizare" active={view === 'settings'} onClick={() => setView('settings')} />
        </nav>
        <div className="sidebar-bottom">
          <div className="family-card"><span className="family-card-icon"><UsersRound size={18} /></span><strong>Casa e mai simplă împreună</strong><p>Invită-i pe cei dragi să țină casa în ordine.</p><button className="family-link" type="button" onClick={handleInvite} disabled={busy}>Invită un membru <ArrowRight size={14} /></button></div>
          <div className="profile-row"><span className="avatar">{firstName.slice(0, 1).toUpperCase()}</span><span className="profile-copy"><strong>{data.user.name}</strong><small>{data.user.id.startsWith('guest:') ? 'Acces public' : <a href="/account">Setări cont</a>}</small></span>{data.user.id.startsWith('guest:') ? <button className="text-button" type="button" onClick={() => router.push('/sign-in')}>Intră în cont</button> : <button className="icon-button small" type="button" onClick={signOut} aria-label="Deconectare"><LogOut size={17} /></button>}</div>
        </div>
      </aside>

      <main className="main-area">
        {!data.user.id.startsWith('guest:') && <GuestImportNotice onImported={refresh} />}
        <header className="topbar">
          <div className="mobile-brand"><a className="brand" href="/" aria-label="CasaSmart"><span className="brand-mark"><span /></span><span>casa<span className="brand-accent">smart</span></span></a></div>
          <div className="breadcrumb"><span>Gospodăria mea</span><span className="breadcrumb-slash">/</span><strong>{viewLabel(view)}</strong></div>
          <div className="topbar-actions"><span className="date-label">Astăzi, {new Intl.DateTimeFormat('ro-RO', { day: 'numeric', month: 'long' }).format(new Date())}</span>{data.user.id.startsWith('guest:') ? <button className="text-button" type="button" onClick={() => router.push('/sign-in')}>Intră în cont</button> : <a className="text-button mobile-account-link" href="/account">Cont</a>}<button className="icon-button notification-button" aria-label={lowStock.length ? `${lowStock.length} alerte de stoc redus` : 'Notificări'} type="button" onClick={() => setView('inventory')}><Bell size={18} />{lowStock.length > 0 && <span className="notification-dot" />}</button></div>
        </header>

        <div className="page-content">
          {message && <div className="toast-message" role="status"><span>{message}</span><button type="button" className="icon-button small" aria-label="Închide mesajul" onClick={() => setMessage('')}><X size={15} /></button></div>}
          {view === 'overview' && <Overview data={data} lowStock={lowStock} estimatedTotal={estimatedTotal} setView={setView} onAdd={() => setModal('inventory')} onInvite={handleInvite} />}
          {view === 'inventory' && <InventoryView items={filteredInventory} category={category} setCategory={setCategory} categories={categories} query={query} setQuery={setQuery} onAdd={() => setModal('inventory')} onConsume={(id) => runAction(() => consumeInventoryItem(id), 'Stocul a fost actualizat.')} onDelete={(id) => runAction(() => deleteInventoryItem(id))} />}
          {view === 'shopping' && <ShoppingView items={data.shopping} onAdd={() => setModal('shopping')} onAddBasics={() => runAction(async () => { const result = await addPantryStarterPack(); return result }, 'Pachetul de bază a fost adăugat pe listă, fără dubluri.')} onToggle={(id) => runAction(() => toggleShoppingItem(id))} onDelete={(id) => runAction(() => deleteShoppingItem(id))} total={estimatedTotal} />}
          {view === 'budget' && <><FamilyBudget guest={data.user.id.startsWith('guest:')} /><BudgetView items={data.shopping} total={estimatedTotal} /></>}
          {view === 'discounts' && <DiscountsView feed={initialDiscountOffers} />}
          {view === 'utilities' && <UtilitiesView initialBills={initialUtilityBills} />}
          {view === 'auto' && <VehiclesView />}
          {view === 'settings' && <CustomizationView accentId={accent.id} fontScale={fontScale} onFontScale={(value) => runAction(() => setUserFontScale(value), 'Dimensiunea textului a fost actualizată.')} categories={categories} customCategories={data.customization?.customCategories ?? []} newCategory={newCategory} setNewCategory={setNewCategory} onAccent={(id) => runAction(() => setUserAccent(id), 'Culoarea ta a fost actualizată.')} onAddCategory={async (event) => { event.preventDefault(); const name = newCategory; if (await runAction(() => addHouseholdCategory(name), 'Categoria a fost adăugată.')) setNewCategory('') }} onRemoveCategory={(name) => { if (window.confirm(`Ștergi categoria „${name}”? Produsele din această categorie vor trece la „Altele”.`)) void runAction(() => removeHouseholdCategory(name), 'Categoria a fost ștearsă.') }} busy={busy} />}
        </div>
      </main>

      <nav className="mobile-nav" aria-label="Navigare mobilă">
        <NavButton icon={House} label="Acasă" active={view === 'overview'} onClick={() => setView('overview')} />
        <NavButton icon={Boxes} label="Inventar" active={view === 'inventory'} onClick={() => setView('inventory')} />
        <NavButton icon={ShoppingBasket} label="Listă" active={view === 'shopping'} onClick={() => setView('shopping')} />
        <NavButton icon={Wallet} label="Buget" active={view === 'budget'} onClick={() => setView('budget')} />
        <NavButton icon={Percent} label="Oferte" active={view === 'discounts'} onClick={() => setView('discounts')} />
        <NavButton icon={FileText} label="Facturi" active={view === 'utilities'} onClick={() => router.push('/utilities')} />
        <NavButton icon={Car} label="Auto" active={view === 'auto'} onClick={() => router.push('/auto')} />
        <NavButton icon={Settings2} label="Setări" active={view === 'settings'} onClick={() => setView('settings')} />
      </nav>

      {modal === 'inventory' && <Modal title="Adaugă în inventar" description="Scanează codul și păstrează o fotografie a produsului." onClose={() => setModal(null)}><form className="modal-form" action={submitInventory}><label>Numele produsului<input name="name" autoFocus required maxLength={100} placeholder="ex. Detergent de vase" value={productName} onChange={(event) => { setCatalogMatches([]); setProductName(event.target.value); setBarcode(''); setProductDetails(null); setBarcodeMessage('') }} /></label>{catalogSearchBusy && productName.trim().length >= 3 && <p className="field-note" role="status">Caut în baza de produse CasaSmart…</p>}{visibleCatalogMatches.filter((item) => item.barcode !== barcode).length > 0 && <div className="catalog-results" role="listbox" aria-label="Produse și sugestii CasaSmart">{visibleCatalogMatches.filter((item) => item.barcode !== barcode).map((item) => <button key={item.barcode || `${item.name}-${item.brand}-${item.suggestion ? 'suggestion' : 'local'}`} className="catalog-result" type="button" role="option" onClick={() => { setBarcode(item.barcode ?? ''); setProductName(item.brand ? `${item.brand} ${item.name}` : item.name); setProductCategory(item.category); setProductDetails(item.suggestion ? null : item); setBarcodeMessage(item.suggestion ? 'Sugestie orientativă selectată; poți adăuga codul de bare mai târziu.' : 'Produs selectat din baza CasaSmart.') }}><strong>{item.brand ? `${item.brand} · ${item.name}` : item.name}</strong><small>{[item.quantity, item.categories].filter(Boolean).join(' · ') || item.category}{item.suggestion ? ' · sugestie, fără cod de bare' : ` · cod ${item.barcode}`}</small></button>)}</div>}{visibleCatalogMatches.some((item) => item.productUrl.includes('openfoodfacts.org')) && <p className="field-note">Date din <a href="https://openfoodfacts.org/" target="_blank" rel="noreferrer">Open Food Facts</a> · <a href="https://opendatacommons.org/licenses/odbl/1-0/" target="_blank" rel="noreferrer">ODbL</a> · <a href="https://www.feed-me-app.com/open-data.html" target="_blank" rel="noreferrer">Export Feed Me</a></p>}{productName.trim() && <><a className="text-button" href="https://monitorulpreturilor.info/Home/Retail" target="_blank" rel="noreferrer">Caută „{productName.trim()}” pe Monitorul Prețurilor <ArrowRight size={14} /></a><p className="field-note">Căutarea se face manual pe pagina oficială; verifică marca și cantitatea produsului.</p></>}<div className="form-two"><label>Categorie<select name="category" value={categories.includes(productCategory) ? productCategory : categories[0]} onChange={(event) => setProductCategory(event.target.value)}>{categories.map((item) => <option key={item}>{item}</option>)}</select></label><label>Unitate<select name="unit" defaultValue="buc"><option value="buc">bucăți</option><option value="l">litri</option><option value="kg">kilograme</option><option value="pachet">pachete</option></select></label></div><div className="form-two"><label>Cantitate<input name="quantity" type="number" min="0" step="0.1" defaultValue="1" required /></label><label>Stoc minim<input name="minimum" type="number" min="0" step="0.1" defaultValue="1" required /></label></div><label>Cod de bare <span className="optional">opțional</span><div className="barcode-control-row"><input name="barcode" inputMode="numeric" placeholder="Introdu sau scanează codul" value={barcode} onChange={(event) => setBarcode(event.target.value)} /><button className="button button-outline" type="button" onClick={() => setScannerOpen(true)}><Camera size={16} />Scanează</button></div></label>{barcodeMessage && <p className="field-note" role="status">{barcodeMessage}</p>}{productDetails && <p className="field-note"><strong>Ce este:</strong> {productDetails.productType}{productDetails.categories ? ` · ${productDetails.categories}` : ''}{productDetails.brand ? <><br /><strong>Marcă:</strong> {productDetails.brand}</> : null}{productDetails.quantity ? <><br /><strong>Cantitate pe ambalaj:</strong> {productDetails.quantity}</> : null}{productDetails.productUrl ? <><br /><a href={productDetails.productUrl} target="_blank" rel="noreferrer">Vezi fișa produsului</a></> : null}</p>}<label>Fotografie produs <span className="optional">opțional</span><input type="file" accept="image/*" capture="environment" onChange={handlePhotoChange} /><small>Fă o poză cu camera sau alege una din galerie.</small></label>{photoMessage && <p className="field-note" role="status">{photoMessage}</p>}{productPhoto && <img className="product-photo-preview" src={productPhoto} alt="Previzualizare fotografie produs" />}<input type="hidden" name="photo" value={productPhoto} /><button className="button button-primary" type="submit" disabled={busy}>{busy ? 'Se salvează…' : 'Salvează produsul'}</button></form></Modal>}
      {scannerOpen && <BarcodeScannerDialog onDetected={handleBarcodeDetected} onClose={() => setScannerOpen(false)} />}
      {modal === 'shopping' && <Modal title="Adaugă pe listă" description="Notează ce ai nevoie pentru următoarea cumpărătură." onClose={() => setModal(null)}><form className="modal-form" action={submitShopping}><label>Numele produsului<input name="name" autoFocus required maxLength={100} placeholder="ex. Lapte" /></label><div className="form-two"><label>Cantitate<input name="quantity" type="number" min="0.1" step="0.1" defaultValue="1" required /></label><label>Unitate<select name="unit" defaultValue="buc"><option value="buc">bucăți</option><option value="l">litri</option><option value="kg">kilograme</option><option value="pachet">pachete</option></select></label></div><label>Preț estimat <span className="optional">RON · opțional</span><input name="price" type="number" min="0" step="0.01" placeholder="0,00" /></label><button className="button button-primary" type="submit" disabled={busy}>{busy ? 'Se adaugă…' : 'Adaugă pe listă'}</button></form></Modal>}
      {modal === 'invite' && <Modal title="Invită familia" description="Trimite acest link membrilor familiei. Este valabil 14 zile." onClose={() => setModal(null)}><div className="invite-content"><div className="invite-url">{inviteLink || 'Se pregătește linkul…'}</div><button className="button button-primary" type="button" onClick={shareInvite} disabled={!inviteLink}><Share2 size={16} />Trimite în altă aplicație</button><a className="button button-outline" href={`https://wa.me/?text=${encodeURIComponent(`Te invit să te alături gospodăriei noastre CasaSmart: ${inviteLink}`)}`} target="_blank" rel="noreferrer">WhatsApp</a><a className="button button-outline" href={`https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(inviteLink)}`} target="_blank" rel="noreferrer">Facebook</a><a className="button button-outline" href={`sms:?body=${encodeURIComponent(`Te invit să te alături gospodăriei noastre CasaSmart: ${inviteLink}`)}`}>Mesaj SMS</a><a className="button button-outline" href={`mailto:?subject=${encodeURIComponent('Invitație CasaSmart')}&body=${encodeURIComponent(`Te invit să te alături gospodăriei noastre CasaSmart: ${inviteLink}`)}`}>E-mail</a><button className="button button-outline" type="button" onClick={copyInvite} disabled={!inviteLink}><Copy size={16} />Copiază linkul</button><p>„Trimite în altă aplicație” deschide opțiunile de distribuire ale telefonului, inclusiv TikTok dacă este disponibil. Oricine are linkul se poate alătura gospodăriei tale; distribuie-l doar cu persoane de încredere.</p></div></Modal>}
    </div>
  )
}

async function compressProductPhoto(file: File): Promise<string> {
  if (!file.type.startsWith('image/')) throw new Error('Alege un fișier imagine.')
  if (file.size > 15_000_000) throw new Error('Imaginea este prea mare. Alege o fotografie sub 15 MB.')

  const objectUrl = URL.createObjectURL(file)
  try {
    const image = new Image()
    const loaded = new Promise<void>((resolve, reject) => {
      image.onload = () => resolve()
      image.onerror = () => reject(new Error('Nu am putut deschide fotografia.'))
    })
    image.src = objectUrl
    await loaded

    for (const [maximum, quality] of [[960, 0.7], [800, 0.58], [640, 0.48]] as const) {
      const scale = Math.min(1, maximum / Math.max(image.naturalWidth, image.naturalHeight))
      const canvas = document.createElement('canvas')
      canvas.width = Math.max(1, Math.round(image.naturalWidth * scale))
      canvas.height = Math.max(1, Math.round(image.naturalHeight * scale))
      const context = canvas.getContext('2d')
      if (!context) throw new Error('Nu am putut procesa fotografia.')
      context.drawImage(image, 0, 0, canvas.width, canvas.height)
      const blob = await new Promise<Blob>((resolve, reject) => {
        canvas.toBlob((result) => result ? resolve(result) : reject(new Error('Nu am putut comprima fotografia.')), 'image/jpeg', quality)
      })
      if (blob.size > 300_000) continue
      return await new Promise<string>((resolve, reject) => {
        const reader = new FileReader()
        reader.onload = () => typeof reader.result === 'string' ? resolve(reader.result) : reject(new Error('Nu am putut citi fotografia.'))
        reader.onerror = () => reject(new Error('Nu am putut citi fotografia.'))
        reader.readAsDataURL(blob)
      })
    }
    throw new Error('Fotografia nu a putut fi micșorată suficient. Încearcă o poză mai simplă.')
  } finally {
    URL.revokeObjectURL(objectUrl)
  }
}

function UtilitiesView({ initialBills }: { initialBills: UtilityBill[] }) {
  const billForm = useRef<HTMLFormElement>(null)
  const [bills, setBills] = useState(initialBills)
  const [billSort, setBillSort] = useState<'recent' | 'due' | 'oldest'>('recent')
  const [referenceEnabled, setReferenceEnabled] = useState(false)
  const [editingReferenceId, setEditingReferenceId] = useState<string | null>(null)
  const [editingBillId, setEditingBillId] = useState<string | null>(null)
  const [transferBillId, setTransferBillId] = useState<string | null>(null)
  const [signature, setSignature] = useState<{ billId: string; url?: string } | null>(null)
  const editingBill = bills.find((bill) => bill.id === editingBillId)
  const sortedBills = useMemo(() => [...bills].sort((a, b) => {
    if (billSort === 'due') return a.dueDate.localeCompare(b.dueDate) || b.billingPeriod.localeCompare(a.billingPeriod) || b.createdAt.localeCompare(a.createdAt)
    if (billSort === 'oldest') return a.billingPeriod.localeCompare(b.billingPeriod) || a.dueDate.localeCompare(b.dueDate) || a.createdAt.localeCompare(b.createdAt)
    return b.billingPeriod.localeCompare(a.billingPeriod) || b.dueDate.localeCompare(a.dueDate) || b.createdAt.localeCompare(a.createdAt)
  }), [bills, billSort])
  const utilityMoney = new Intl.NumberFormat('ro-RO', { style: 'currency', currency: 'RON' })
  useEffect(() => {
    let active = true
    void getUtilityBillReferenceAvailability().then((enabled) => { if (active) setReferenceEnabled(enabled) }).catch(() => {})
    return () => { active = false }
  }, [])
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const unpaid = bills.filter((bill) => !bill.paid)
  const today = new Date(Date.now() - new Date().getTimezoneOffset() * 60_000).toISOString().slice(0, 10)
  const overdue = unpaid.filter((bill) => bill.dueDate < today)
  const totalDue = unpaid.reduce((sum, bill) => sum + bill.amount, 0)
  function applyBillText(draft: ReturnType<typeof parseUtilityBillText>) {
    const form = billForm.current
    if (!form) return
    for (const [name, value] of Object.entries(draft)) {
      const field = form.elements.namedItem(name)
      if (field instanceof HTMLInputElement || field instanceof HTMLSelectElement) field.value = value
    }
    form.scrollIntoView({ behavior: 'smooth', block: 'center' })
  }
  const serviceLabels: Record<string, string> = {
    electricity: 'Electricitate', gas: 'Gaze', water: 'Apă', internet: 'Internet',
    mobile: 'Telefonie mobilă', other: 'Altă utilitate',
  }

  async function runBillAction(action: () => Promise<unknown>, successText: string) {
    setBusy(true)
    setMessage('')
    setError('')
    try {
      await action()
      setBills(await getUtilityBills())
      setMessage(successText)
      return true
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Nu am putut actualiza facturile.')
      return false
    } finally {
      setBusy(false)
    }
  }

  async function submitBill(formData: FormData) {
    const input = {
      provider: String(formData.get('provider') ?? ''),
      serviceType: String(formData.get('serviceType') ?? ''),
      amount: Number(formData.get('amount')),
      dueDate: String(formData.get('dueDate') ?? ''),
      billingPeriod: String(formData.get('billingPeriod') ?? ''),
      reference: String(formData.get('reference') ?? ''),
    }
    const saved = await runBillAction(
      () => editingBillId ? updateUtilityBill(editingBillId, input) : addUtilityBill(input),
      editingBillId ? 'Factura a fost actualizată.' : 'Factura a fost adăugată.',
    )
    if (saved) {
      setEditingBillId(null)
      const form = document.getElementById('utility-bill-form') as HTMLFormElement | null
      form?.reset()
    }
  }

  async function startPayment(bill: UtilityBill) {
    setBusy(true)
    setError('')
    setMessage('')
    try {
      const preview = await getUtilityPaymentQuote(bill.id)
      if (!preview.ok) { setError(preview.message); return }
      const quote = preview.quote
      const amount = new Intl.NumberFormat('ro-RO', { style: 'currency', currency: quote.currency }).format(Number(quote.amount))
      const mode = quote.mode === 'sandbox' ? ' în mediul de test' : quote.mode === 'demo' ? ' simulată local, fără transfer bancar' : ''
      if (!window.confirm(`Confirmi plata${mode}?\nFurnizor: ${quote.provider}\nBeneficiar: ${quote.creditorName}\nIBAN: ${quote.creditorIban}\nSumă: ${amount}\nReferință: ${quote.referenceHint}\nVerifică datele cu factura originală.`)) return
      const result = await startUtilityPayment(bill.id, quote.token)
      if (!result.ok) {
        setError(result.message)
        setBills(await getUtilityBills())
        return
      }
      window.location.assign(result.redirectUrl)
    } catch {
      setError('Plata nu poate fi inițiată acum. Verifică starea înainte de a încerca din nou.')
    } finally { setBusy(false) }
  }

  async function checkPayment(bill: UtilityBill) {
    setSignature(null)
    await runBillAction(async () => {
      const result = await checkUtilityPayment(bill.id)
      if (!result.ok) throw new Error(result.message)
      if (result.requiresSignature) setSignature({ billId: bill.id, url: result.signatureUrl })
    }, 'Starea plății a fost actualizată.')
  }

  function displayDate(value: string) {
    return new Intl.DateTimeFormat('ro-RO', { day: 'numeric', month: 'long', year: 'numeric' }).format(new Date(`${value}T12:00:00`))
  }

  return <section className="content-section">
    <div className="section-heading"><div><p className="eyebrow">FACTURILE GOSPODĂRIEI</p><h1>Utilități</h1><p className="welcome-subtitle">Ține evidența facturilor și a scadențelor într-un singur loc.</p></div></div>
    {message && <div className="toast-message" role="status"><span>{message}</span><button type="button" className="icon-button small" aria-label="Închide mesajul" onClick={() => setMessage('')}><X size={15} /></button></div>}
    {error && <div className="toast-message" role="alert"><span>{error}</span><button type="button" className="icon-button small" aria-label="Închide mesajul" onClick={() => setError('')}><X size={15} /></button></div>}
    {bills.some(bill => bill.paymentMode === 'demo') && <p className="field-note" role="note">Plățile din demo sunt doar simulări locale. Nu se transferă bani, iar factura rămâne neachitată.</p>}
    <div className="utility-summary">
      <div className="summary-card"><span className="summary-label">DE PLATĂ</span><strong>{utilityMoney.format(totalDue)}</strong><small>{unpaid.length} facturi neachitate</small></div>
      <div className="summary-card"><span className="summary-label">SCADENTE</span><strong>{overdue.length}</strong><small>facturi cu termen depășit</small></div>
      <div className="summary-card"><span className="summary-label">ÎNREGISTRATE</span><strong>{bills.length}</strong><small>facturi în gospodărie</small></div>
    </div>
      <UtilityOperatorInbox referenceEnabled={referenceEnabled} onImported={async () => { setBills(await getUtilityBills()) }} />
      <div className="utilities-grid">
      <section className="panel utility-card">
        <div className="panel-heading"><div><span className="panel-kicker">URMĂREȘTE SCADENȚELE</span><h2>Facturile tale</h2></div>
          <label className="utility-sort" htmlFor="utility-bill-sort"><span>Sortează</span><select id="utility-bill-sort" value={billSort} onChange={event => setBillSort(event.target.value as typeof billSort)} disabled={busy}>
            <option value="recent">Cele mai recente</option><option value="due">După scadență</option><option value="oldest">Cele mai vechi</option>
          </select></label>
        </div>
        {bills.length === 0 ? <p className="utility-empty">Încă nu ai facturi. Adaugă prima factură pentru a-i urmări suma și scadența.</p> : <div className="utility-bill-list">{sortedBills.map((bill) => {
          const isOverdue = !bill.paid && bill.dueDate < today
          const paymentLocked = ['pending', 'processing', 'succeeded'].includes(bill.paymentStatus ?? '')
          return <article className="utility-bill" key={bill.id}>
            <div className="utility-bill-main"><div><strong>{bill.provider}</strong><span>{serviceLabels[bill.serviceType] || serviceLabels.other} · {bill.billingPeriod}</span></div><strong className="utility-amount">{utilityMoney.format(bill.amount)}</strong></div>
            {bill.referenceHint && <p className="field-note">Referință {bill.referenceHint}</p>}
            {referenceEnabled && !paymentLocked && <div className="utility-actions"><button type="button" className="text-button" disabled={busy} onClick={() => setEditingReferenceId(editingReferenceId === bill.id ? null : bill.id)}>{bill.referenceHint ? 'Modifică referința' : 'Adaugă referință'}</button></div>}
            {referenceEnabled && !paymentLocked && editingReferenceId === bill.id && <form className="utility-form modal-form" action={async (data) => {
              const saved = await runBillAction(() => setUtilityBillReference(bill.id, String(data.get('reference') ?? '')), 'Referința a fost salvată.')
              if (saved) setEditingReferenceId(null)
            }}><label>Referința facturii<input name="reference" maxLength={120} required autoComplete="off" placeholder="Numărul de pe factură" /></label><div className="utility-actions"><button className="button button-primary" disabled={busy} type="submit">Salvează referința</button><button className="text-button" type="button" onClick={() => setEditingReferenceId(null)}>Anulează</button>{bill.referenceHint && <button className="text-button" type="button" disabled={busy} onClick={async () => { const saved = await runBillAction(() => setUtilityBillReference(bill.id, ''), 'Referința a fost eliminată.'); if (saved) setEditingReferenceId(null) }}>Elimină referința</button>}</div></form>}
            {bill.paymentStatus && <p className="field-note" role="status">{bill.paymentMode === 'demo' ? 'Simulare locală · ' : 'Plată online · '}{({ pending: 'în verificare', processing: 'în curs', succeeded: bill.paymentMode === 'demo' ? 'simulată, factura rămâne neachitată' : bill.paymentMode === 'sandbox' ? 'confirmată în test' : 'confirmată', failed: 'respinsă', cancelled: 'anulată', expired: 'expirată', refunded: 'rambursată' } as Record<string, string>)[bill.paymentStatus] || 'în verificare'}</p>}
            {!bill.paid && !paymentLocked && <div className="utility-actions"><button className="text-button" type="button" onClick={() => setTransferBillId(transferBillId === bill.id ? null : bill.id)}>Date pentru transfer bancar</button></div>}
            {!bill.paid && !paymentLocked && transferBillId === bill.id && <UtilityBankTransfer key={bill.id} billId={bill.id} onClose={() => setTransferBillId(null)} />}
            {bill.canPayOnline && <div className="utility-actions"><button className="button button-primary" type="button" disabled={busy} onClick={() => void startPayment(bill)}>{bill.paymentMode === 'demo' ? 'Simulează plata' : bill.paymentMode === 'sandbox' ? 'Plătește în test' : 'Plătește online'}</button></div>}
            {paymentLocked && !bill.paid && bill.canCheckPayment && <div className="utility-actions"><button className="text-button" type="button" disabled={busy} onClick={() => void checkPayment(bill)}>Verifică starea plății</button></div>}
            {signature?.billId === bill.id && paymentLocked && !bill.paid && <div className="utility-actions">
              <p className="field-note">Plata necesită autorizarea unui semnatar suplimentar.</p>
              {signature.url ? <a className="button button-primary" href={signature.url} target="_blank" rel="noopener noreferrer" onClick={() => setSignature(null)}>Deschide autorizarea SmartPay</a>
                : <p className="field-note">Linkul nu poate fi verificat. Contactează furnizorul de plăți înainte de a continua.</p>}
            </div>}
            {paymentLocked && !bill.paid && !bill.canCheckPayment && <p className="field-note">Plata necesită verificare. Nu iniția o plată nouă.</p>}
            {!bill.paid && <div className="utility-actions">
              <a className="text-button" href={`/api/utilities/bills/${bill.id}/calendar`} download>Adaugă scadența în calendar</a>
              {!bill.paymentStatus && <button className="text-button" type="button" disabled={busy} onClick={() => {
                setEditingBillId(bill.id)
                document.getElementById('utility-bill-form')?.scrollIntoView({ behavior: 'smooth', block: 'center' })
              }}>Editează factura</button>}
            </div>}
            <div className="utility-bill-footer"><span className={`utility-status${bill.paid ? ' is-paid' : isOverdue ? ' is-overdue' : ''}`}>{bill.paid ? 'Achitată' : isOverdue ? `Scadentă de la ${displayDate(bill.dueDate)}` : `Scadentă la ${displayDate(bill.dueDate)}`}</span><div className="utility-actions">{!paymentLocked && <button className="text-button" type="button" disabled={busy} onClick={() => void runBillAction(() => markUtilityBillPaid(bill.id, !bill.paid), bill.paid ? 'Factura a fost marcată ca neachitată.' : 'Factura a fost marcată ca achitată.')}>{bill.paid ? 'Marchează neachitată' : 'Marchează achitată'}</button>}<button className="icon-button small" type="button" disabled={busy} aria-label={`Șterge factura de la ${bill.provider}`} onClick={() => void runBillAction(() => deleteUtilityBill(bill.id), 'Factura a fost ștearsă.')}><Trash2 size={15} /></button></div></div>
          </article>
        })}</div>}
      </section>
      <section className="panel utility-card">
        <div className="panel-heading"><div><span className="panel-kicker">{editingBill ? 'MODIFICARE FACTURĂ' : 'FACTURĂ NOUĂ'}</span><h2>{editingBill ? 'Editează factura' : 'Adaugă o factură'}</h2></div></div>
        {!editingBill && <UtilityBillTextImport onApply={applyBillText} referenceEnabled={referenceEnabled} />}
        <form ref={billForm} id="utility-bill-form" key={editingBillId ?? 'new'} className="utility-form modal-form"
          onSubmit={event => { event.preventDefault(); void submitBill(new FormData(event.currentTarget)) }}>
          <label>Furnizor<input name="provider" required maxLength={100} defaultValue={editingBill?.provider ?? ''} placeholder="ex. Electrica, Engie, Apa Nova" /></label>
          <div className="form-two"><label>Tipul utilității<select name="serviceType" defaultValue={editingBill?.serviceType ?? 'electricity'}><option value="electricity">Electricitate</option><option value="gas">Gaze</option><option value="water">Apă</option><option value="internet">Internet</option><option value="mobile">Telefonie mobilă</option><option value="other">Altă utilitate</option></select></label><label>Valoare (RON)<input name="amount" type="number" min="0.01" max="1000000" step="0.01" defaultValue={editingBill?.amount ?? ''} required placeholder="ex. 185,50" /></label></div>
          <div className="form-two"><label>Luna facturii<input name="billingPeriod" type="month" defaultValue={editingBill?.billingPeriod ?? ''} required /></label><label>Data scadenței<input name="dueDate" type="date" defaultValue={editingBill?.dueDate ?? ''} required /></label></div>
          {referenceEnabled && !editingBill && <label>Referința facturii <span className="optional">opțional</span><input name="reference" maxLength={120} autoComplete="off" placeholder="Numărul de pe factură" /></label>}
          {editingBill && <p className="field-note">Dacă schimbi furnizorul, referința facturii va fi eliminată.</p>}
          <button className="button button-primary" type="submit" disabled={busy}>{busy ? 'Se salvează…' : editingBill ? 'Salvează modificările' : 'Adaugă factura'}</button>
          {editingBill && <button type="button" className="text-button" onClick={() => setEditingBillId(null)}>Anulează modificarea</button>}
        </form>
        <div className="utility-payment-note"><strong>Plata online</strong><p>Plata online apare pentru furnizorii configurați și facturile cu referință. CasaSmart nu colectează date de card. Confirmarea se verifică prin furnizorul de plăți.</p></div>
      </section>
    </div>
  </section>
}

function viewLabel(view: View) { return ({ overview: 'Prezentare', inventory: 'Inventar', shopping: 'Cumpărături', budget: 'Buget', discounts: 'Oferte', utilities: 'Utilități', auto: 'Auto', settings: 'Personalizare' })[view] }

function NavButton({ icon: Icon, label, active, onClick, count }: { icon: typeof House; label: string; active: boolean; onClick: () => void; count?: number }) {
  return <button className={`nav-item${active ? ' is-active' : ''}`} type="button" onClick={onClick} aria-current={active ? 'page' : undefined}><Icon size={19} strokeWidth={active ? 2.2 : 1.8} /><span>{label}</span>{typeof count === 'number' && count > 0 && <span className="nav-count">{count}</span>}</button>
}

function Overview({ data, lowStock, estimatedTotal, setView, onAdd, onInvite }: { data: DashboardData; lowStock: InventoryItem[]; estimatedTotal: number; setView: (view: View) => void; onAdd: () => void; onInvite: () => void }) {
  const firstName = data.user.name.split(' ')[0]
  const progress = data.inventory.length ? Math.round(((data.inventory.length - lowStock.length) / data.inventory.length) * 100) : 100
  return <>
    <section className="welcome-row"><div><p className="eyebrow">{new Intl.DateTimeFormat('ro-RO', { weekday: 'long' }).format(new Date()).toLocaleUpperCase('ro-RO')}, O ZI BUNĂ PENTRU ORDINE</p><h1>Bună, {firstName} <span className="greeting-period">.</span></h1><p className="welcome-subtitle">Casa ta e în echilibru. Uite ce se întâmplă astăzi.</p></div><button className="button button-primary add-main" type="button" onClick={onAdd}><Plus size={17} />Adaugă produs</button></section>
    <section className="summary-grid" aria-label="Rezumatul gospodăriei">
      <SummaryCard icon={Boxes} label="Produse în casă" value={String(data.inventory.length).padStart(2, '0')} note="în inventarul tău" tone="green" />
      <SummaryCard icon={CircleAlert} label="Stoc redus" value={String(lowStock.length).padStart(2, '0')} note={lowStock.length ? 'necesită atenție' : 'totul este în regulă'} tone="amber" onClick={() => setView('inventory')} />
      <SummaryCard icon={ClipboardList} label="Pe lista de cumpărături" value={String(data.shopping.filter((item) => !item.checked).length).padStart(2, '0')} note="lucruri de luat" tone="blue" onClick={() => setView('shopping')} />
      <SummaryCard icon={Wallet} label="Cumpărături estimate" value={money.format(estimatedTotal)} note="pentru lista curentă" tone="violet" onClick={() => setView('budget')} />
    </section>
    <section className="dashboard-grid">
      <div className="panel inventory-panel"><div className="panel-heading"><div><span className="panel-kicker">CASA TA</span><h2>Inventar recent</h2></div><button className="text-button" type="button" onClick={() => setView('inventory')}>Vezi inventarul <ArrowRight size={15} /></button></div>
        {data.inventory.length ? <div className="inventory-list">{data.inventory.slice(0, 5).map((item) => <InventoryRow key={item.id} item={item} compact />)}</div> : <EmptyState title="Inventarul tău începe aici" text="Adaugă produsele pe care vrei să le urmărești în gospodărie." action="Adaugă primul produs" onClick={onAdd} />}
        <div className="stock-health"><div className="stock-health-top"><span>Starea stocurilor</span><strong>{progress}%</strong></div><div className="progress-track"><span style={{ width: `${progress}%` }} /></div><small>{lowStock.length ? `${lowStock.length} produse au nevoie de completare` : 'Toate produsele sunt peste pragul minim'}</small></div>
      </div>
      <div className="side-column">
        <div className="shopping-highlight"><div className="shopping-highlight-icon"><ShoppingBasket size={19} /></div><span className="panel-kicker">URMĂTOAREA IEȘIRE</span><h2>Lista ta e pregătită.</h2><p>{data.shopping.filter((item) => !item.checked).length ? `${data.shopping.filter((item) => !item.checked).length} produse te așteaptă la cumpărături.` : 'Adaugă ce ai nevoie și lista te însoțește.'}</p><button className="button button-light" type="button" onClick={() => setView('shopping')}>Deschide lista <ArrowRight size={15} /></button><div className="highlight-decoration" aria-hidden="true"><ShoppingBasket size={86} strokeWidth={0.8} /></div></div>
        <div className="family-panel"><div className="family-panel-title"><span className="family-avatar-stack"><span>{firstName.slice(0, 1)}</span>{data.household.members > 1 && <span>+</span>}</span><button className="icon-button small" type="button" aria-label="Invită membri" onClick={onInvite}><Plus size={16} /></button></div><strong>{data.household.name}</strong><p>{data.household.members} {data.household.members === 1 ? 'membru organizează' : 'membri organizează'} gospodăria împreună.</p><button type="button" className="family-link" onClick={onInvite}>Invită familia <ArrowRight size={14} /></button></div>
      </div>
    </section>
    <section className="tip-banner"><span className="tip-icon"><Sparkles size={17} /></span><div><strong>Un mic pont pentru casa ta</strong><p>Când un produs ajunge la stocul minim, îl adăugăm automat pe lista de cumpărături.</p></div><span className="tip-leaf" aria-hidden="true"><Leaf size={28} /></span></section>
  </>
}

function SummaryCard({ icon: Icon, label, value, note, tone, onClick }: { icon: typeof House; label: string; value: string; note: string; tone: string; onClick?: () => void }) {
  const content = <><div className={`summary-icon tone-${tone}`}><Icon size={18} /></div><span className="summary-label">{label}</span><strong className="summary-value">{value}</strong><span className="summary-note">{note}</span></>
  return onClick ? <button className="summary-card summary-card-button" type="button" onClick={onClick}>{content}</button> : <div className="summary-card">{content}</div>
}

function CustomizationView({ accentId, fontScale, onFontScale, categories, customCategories, newCategory, setNewCategory, onAccent, onAddCategory, onRemoveCategory, busy }: { accentId: string; fontScale: number; onFontScale: (value: number) => void; categories: string[]; customCategories: string[]; newCategory: string; setNewCategory: (value: string) => void; onAccent: (id: string) => void; onAddCategory: (event: React.FormEvent<HTMLFormElement>) => void; onRemoveCategory: (name: string) => void; busy: boolean }) {
  return <section className="content-section"><div className="section-heading"><div><p className="eyebrow">SPAȚIUL TĂU, ALEGERILE TALE</p><h1>Personalizare</h1><p className="welcome-subtitle">Culoarea este salvată în contul tău. Categoriile sunt comune gospodăriei și membrilor invitați.</p></div></div><div className="customization-grid"><section className="panel customization-card"><div className="panel-heading"><div><span className="panel-kicker">ASPECT</span><h2>Culoarea aplicației</h2></div><Palette size={19} /></div><p className="customization-description">Alege culoarea accentului pentru butoane, selecții și elementele principale.</p><div className="theme-options" role="radiogroup" aria-label="Culoarea aplicației">{accentColors.map(color => <button key={color.id} className={`theme-option${accentId === color.id ? ' selected' : ''}`} type="button" role="radio" aria-checked={accentId === color.id} onClick={() => onAccent(color.id)} disabled={busy}><span className="theme-swatch" style={{ backgroundColor: color.color }} />{color.label}{accentId === color.id && <Check size={15} />}</button>)}</div><div className="font-size-setting"><strong>Dimensiunea textului</strong><p>Alege text mai mare dacă este greu de citit.</p><div className="font-size-options" role="group" aria-label="Dimensiunea textului">{fontScaleOptions.map(option => <button key={option.value} className={`font-size-option${fontScale === option.value ? ' selected' : ''}`} type="button" aria-pressed={fontScale === option.value} onClick={() => onFontScale(option.value)} disabled={busy}><span aria-hidden="true">Aa</span><span>{option.label}</span></button>)}</div></div></section><section className="panel customization-card"><div className="panel-heading"><div><span className="panel-kicker">INVENTAR</span><h2>Categorii de produse</h2></div><Boxes size={19} /></div><p className="customization-description">Adaugă propriile categorii. Categoriile implicite rămân disponibile.</p><form className="category-create-form" onSubmit={onAddCategory}><input aria-label="Numele noii categorii" value={newCategory} onChange={event => setNewCategory(event.target.value)} maxLength={32} placeholder="ex. Grădină" /><button className="button button-primary" type="submit" disabled={busy || newCategory.trim().length < 2}><Plus size={15} />Adaugă</button></form><div className="custom-category-list">{categories.map(name => <div key={name} className="custom-category-row"><span>{name}</span>{customCategories.includes(name) ? <button className="icon-button row-action delete-action" type="button" aria-label={`Șterge categoria ${name}`} title="Șterge categoria" disabled={busy} onClick={() => onRemoveCategory(name)}><Trash2 size={15} /></button> : <small>Implicită</small>}</div>)}</div><p className="field-note">La ștergerea unei categorii personalizate, produsele ei sunt mutate la „Altele”.</p></section></div></section>
}

function InventoryView({ items, category, setCategory, categories, query, setQuery, onAdd, onConsume, onDelete }: { items: InventoryItem[]; category: string; setCategory: (category: string) => void; categories: string[]; query: string; setQuery: (query: string) => void; onAdd: () => void; onConsume: (id: string) => void; onDelete: (id: string) => void }) {
  return <section className="content-section"><div className="section-heading"><div><p className="eyebrow">TOT CE AI ACASĂ</p><h1>Inventar</h1><p className="welcome-subtitle">Urmărește produsele și află din timp ce trebuie completat.</p></div><button className="button button-primary" type="button" onClick={onAdd}><Plus size={17} />Adaugă produs</button></div><div className="list-toolbar"><div className="search-field"><Search size={17} /><input aria-label="Caută în inventar" placeholder="Caută un produs..." value={query} onChange={(event) => setQuery(event.target.value)} /></div><div className="category-tabs" role="group" aria-label="Filtrează după categorie"><button type="button" className={`category-tab${category === 'Toate' ? ' selected' : ''}`} onClick={() => setCategory('Toate')}>Toate</button>{categories.map((item) => <button key={item} type="button" className={`category-tab${category === item ? ' selected' : ''}`} onClick={() => setCategory(item)}>{item}</button>)}</div></div><div className="panel full-list-panel">{items.length ? <div className="inventory-list">{items.map((item) => <InventoryRow key={item.id} item={item} onConsume={() => onConsume(item.id)} onDelete={() => onDelete(item.id)} />)}</div> : <EmptyState title="Nu am găsit produse" text="Încearcă altă căutare sau adaugă un produs nou." action="Adaugă produs" onClick={onAdd} />}</div></section>
}

function InventoryRow({ item, compact = false, onConsume, onDelete }: { item: InventoryItem; compact?: boolean; onConsume?: () => void; onDelete?: () => void }) {
  const low = item.quantity <= item.minimum
  const Icon = categoryIcons[item.category] ?? Package
  return <div className={`inventory-row${compact ? ' compact-row' : ''}`}><span className={`product-icon${low ? ' product-icon-low' : ''}`}>{item.hasPhoto ? <img className="product-photo-thumb" src={`/api/inventory/${encodeURIComponent(item.id)}/photo?v=${item.updatedAt.getTime()}`} alt="" loading="lazy" /> : <Icon size={18} />}</span><span className="product-info"><strong>{item.name}</strong><small>{item.category} <span>·</span> prag minim {item.minimum} {item.unit}{item.barcode ? <span> · cod {item.barcode}</span> : null}</small></span><span className="quantity-cell"><strong className={low ? 'quantity-low' : ''}>{item.quantity} <small>{item.unit}</small></strong><span className={`stock-label${low ? ' stock-label-low' : ''}`}>{low ? 'Stoc redus' : 'În stoc'}</span></span>{onConsume && <button className="icon-button row-action" type="button" onClick={onConsume} aria-label={`Scade o unitate din ${item.name}`} title="Consumă o unitate"><Minus size={15} /></button>}{onDelete && <button className="icon-button row-action delete-action" type="button" onClick={onDelete} aria-label={`Șterge ${item.name}`} title="Șterge produsul"><Trash2 size={15} /></button>}</div>
}

function ShoppingView({ items, onAdd, onAddBasics, onToggle, onDelete, total }: { items: ShoppingItem[]; onAdd: () => void; onAddBasics: () => void; onToggle: (id: string) => void; onDelete: (id: string) => void; total: number }) {
  const pending = items.filter((item) => !item.checked)
  const checked = items.filter((item) => item.checked)
  return <section className="content-section"><div className="section-heading"><div><p className="eyebrow">LISTA FAMILIEI</p><h1>Cumpărături</h1><p className="welcome-subtitle">Tot ce vă trebuie, într-un singur loc.</p></div><div className="shopping-heading-actions"><button className="button button-outline" type="button" onClick={onAddBasics}><Plus size={16} />Pachet de bază</button><button className="button button-primary" type="button" onClick={onAdd}><Plus size={17} />Adaugă pe listă</button></div></div><div className="shopping-layout"><div className="panel shopping-list-panel"><div className="panel-heading shopping-heading"><div><span className="panel-kicker">DE CUMPĂRAT</span><h2>{pending.length} {pending.length === 1 ? 'produs' : 'produse'}</h2></div><span className="shopping-count">{pending.length} rămase</span></div>{pending.length ? <div className="shopping-items">{pending.map((item) => <ShoppingRow key={item.id} item={item} onToggle={() => onToggle(item.id)} onDelete={() => onDelete(item.id)} />)}</div> : <EmptyState title="Lista e goală" text="Adaugă produse sau completează stocurile reduse." action="Adaugă primul produs" onClick={onAdd} />}{checked.length > 0 && <><div className="checked-heading">CUMPĂRATE <span>{checked.length}</span></div><div className="shopping-items checked-items">{checked.map((item) => <ShoppingRow key={item.id} item={item} onToggle={() => onToggle(item.id)} onDelete={() => onDelete(item.id)} />)}</div></>}</div><aside className="panel estimate-card"><span className="panel-kicker">ESTIMARE COȘ</span><strong className="estimate-total">{money.format(total)}</strong><p>Estimare calculată din prețurile pe care le-ai adăugat.</p><div className="estimate-divider" /><div className="estimate-line"><span>Produse pe listă</span><strong>{pending.length}</strong></div><div className="estimate-line"><span>Prețuri cunoscute</span><strong>{pending.filter((item) => item.estimatedPrice).length}</strong></div><div className="estimate-note"><Wallet size={16} /><span>Adaugă prețuri estimate ca să-ți planifici bugetul.</span></div></aside></div></section>
}

function ShoppingRow({ item, onToggle, onDelete }: { item: ShoppingItem; onToggle: () => void; onDelete: () => void }) {
  return <div className={`shopping-row${item.checked ? ' is-checked' : ''}`}><button className="check-control" type="button" onClick={onToggle} aria-label={item.checked ? `Marchează ${item.name} ca necumpărat` : `Marchează ${item.name} ca cumpărat`} aria-pressed={item.checked}>{item.checked && <Check size={13} />}</button><button className="shopping-item-name" type="button" onClick={onToggle}><strong>{item.name}</strong><small>{item.quantity} {item.unit}</small></button>{item.estimatedPrice !== null && <span className="shopping-price">{money.format(item.estimatedPrice * item.quantity)}</span>}<button className="icon-button row-action delete-action" type="button" onClick={onDelete} aria-label={`Șterge ${item.name} de pe listă`}><Trash2 size={15} /></button></div>
}

function BudgetView({ items, total }: { items: ShoppingItem[]; total: number }) {
  const top = items.filter((item) => !item.checked && item.estimatedPrice !== null).sort((a, b) => (b.estimatedPrice ?? 0) - (a.estimatedPrice ?? 0)).slice(0, 5)
  return <section className="content-section"><div className="section-heading"><div><p className="eyebrow">PLANIFICĂ FĂRĂ SURPRIZE</p><h1>Estimarea cumpărăturilor</h1><p className="welcome-subtitle">O privire clară asupra costurilor estimate pentru cumpărături.</p></div></div><div className="budget-grid"><div className="budget-hero"><div className="budget-hero-top"><span className="budget-hero-icon"><Wallet size={19} /></span><span className="budget-period">LISTA CURENTĂ</span></div><p>Estimare cumpărături</p><strong>{money.format(total)}</strong><small>Pe baza prețurilor adăugate de tine</small><div className="budget-hero-bottom"><span><ShoppingBasket size={15} />{items.filter((item) => !item.checked).length} produse rămase</span><span><UsersRound size={15} />Bugetul familiei</span></div></div><div className="panel budget-breakdown"><div className="panel-heading"><div><span className="panel-kicker">DETALII</span><h2>Produse cu preț</h2></div><span className="budget-count">{top.length} produse</span></div>{top.length ? top.map((item) => <div className="budget-row" key={item.id}><span className="budget-row-dot" /><span>{item.name}<small>{item.quantity} {item.unit}</small></span><strong>{money.format((item.estimatedPrice ?? 0) * item.quantity)}</strong></div>) : <div className="budget-empty"><Wallet size={22} /><strong>Bugetul tău începe cu o estimare</strong><p>Adaugă un preț estimat pe lista de cumpărături pentru a vedea costul total.</p></div>}</div></div><p className="disclaimer">Prețurile sunt introduse manual și au rol orientativ. Compararea automată între magazine va fi disponibilă într-o versiune viitoare.</p></section>
}

function EmptyState({ title, text, action, onClick }: { title: string; text: string; action: string; onClick: () => void }) {
  return <div className="empty-state"><span className="empty-icon"><Boxes size={20} /></span><strong>{title}</strong><p>{text}</p><button className="button button-outline" type="button" onClick={onClick}>{action} <ArrowRight size={15} /></button></div>
}

function Modal({ title, description, onClose, children }: { title: string; description: string; onClose: () => void; children: React.ReactNode }) {
  return <div className="modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose() }}><section className="modal-card" role="dialog" aria-modal="true" aria-labelledby="modal-title"><div className="modal-heading"><div><h2 id="modal-title">{title}</h2><p>{description}</p></div><button type="button" className="icon-button" onClick={onClose} aria-label="Închide"><X size={19} /></button></div>{children}</section></div>
}
