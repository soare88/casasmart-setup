'use client'

import { useEffect, useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import {
  ArrowRight, Bell, Boxes, Check, ChevronDown, CircleAlert, ClipboardList, Copy,
  House, Leaf, LogOut, Minus, Package, Plus, Search, ShoppingBasket, Sparkles,
  Trash2, UsersRound, Wallet, X, Pencil,
} from 'lucide-react'
import {
  addInventoryItem, addShoppingItem, consumeInventoryItem, createHouseholdInvite,
  deleteInventoryItem, deleteShoppingItem, getDashboardData, toggleShoppingItem,
  updateInventoryItem,
} from '@/app/actions/casasmart'
import { InventoryForm, type InventoryFormValues } from '@/components/inventory-form'
import { StockHistory, type StockEvent } from '@/components/stock-history'
import { InstallAppButton } from '@/components/install-app-button'
import { FinanceBudgetView } from '@/components/finance-budget'
import { authClient } from '@/lib/auth-client'
import { requestStockNotifications, showStockAlerts } from '@/lib/notifications'
import { getExpiryStatus, toDateInputValue } from '@/lib/stock'
import '@/app/stock.css'

type DashboardData = Awaited<ReturnType<typeof getDashboardData>>
type InventoryItem = DashboardData['inventory'][number]
type ShoppingItem = DashboardData['shopping'][number]
type View = 'overview' | 'inventory' | 'shopping' | 'budget'

const categories = ['Toate', 'Alimente', 'Curățenie', 'Igienă', 'Bucătărie', 'Casă', 'Altele']
const categoryIcons: Record<string, typeof Package> = {
  Alimente: Leaf,
  Curățenie: Sparkles,
  Igienă: Package,
  Bucătărie: ShoppingBasket,
  Casă: House,
}
const money = new Intl.NumberFormat('ro-RO', { style: 'currency', currency: 'RON', maximumFractionDigits: 0 })

// The date depends on the browser's time zone, so it is read after mount to keep server and client HTML identical.
function useClientToday() {
  const [today, setToday] = useState<Date | null>(null)
  useEffect(() => {
    setToday(new Date())
  }, [])
  return today
}

export function CasaSmartApp({ initialData }: { initialData: DashboardData }) {
  const router = useRouter()
  const [data, setData] = useState(initialData)
  const [view, setView] = useState<View>('overview')
  const [category, setCategory] = useState('Toate')
  const [query, setQuery] = useState('')
  const [modal, setModal] = useState<'inventory' | 'shopping' | 'invite' | null>(null)
  const [editingItem, setEditingItem] = useState<InventoryItem | null>(null)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [inviteLink, setInviteLink] = useState('')
  const today = useClientToday()

  const lowStock = useMemo(() => data.inventory.filter((item) => item.quantity <= item.minimum), [data.inventory])
  const expiringItems = useMemo(() => data.inventory.filter((item) => {
    const status = getExpiryStatus(item.expiresAt)
    return status !== null && status.tone !== 'ok'
  }), [data.inventory])
  const estimatedTotal = data.shopping.filter((item) => !item.checked).reduce((sum, item) => sum + (item.estimatedPrice ?? 0) * item.quantity, 0)
  const filteredInventory = data.inventory.filter((item) =>
    (category === 'Toate' || item.category === category) && item.name.toLowerCase().includes(query.toLowerCase()),
  )
  const openShopping = data.shopping.filter((item) => !item.checked)
  const completeShopping = data.shopping.filter((item) => item.checked)

  // Server data arrives again after router.refresh(); keep the local copy in sync with it.
  useEffect(() => {
    setData(initialData)
  }, [initialData])

  useEffect(() => {
    void showStockAlerts({
      lowStock: lowStock.map((item) => item.name),
      expiring: expiringItems.map((item) => item.name),
    })
  }, [lowStock, expiringItems])

  async function refresh() {
    const nextData = await getDashboardData()
    setData(nextData)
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

  async function submitInventory(values: InventoryFormValues) {
    const payload = {
      name: values.name,
      category: values.category,
      quantity: Number(values.quantity),
      minimum: Number(values.minimum),
      unit: values.unit,
      barcode: values.barcode,
      expiresOn: values.expiresOn,
      storage: values.storage,
      store: values.store,
    }
    const editing = editingItem
    const saved = editing
      ? await runAction(() => updateInventoryItem(editing.id, payload), 'Produsul a fost actualizat.')
      : await runAction(() => addInventoryItem(payload), 'Produsul a fost adăugat în inventar.')
    if (saved) closeModal()
  }

  function openNewInventory() {
    setEditingItem(null)
    setModal('inventory')
  }

  function openEditInventory(item: InventoryItem) {
    setEditingItem(item)
    setModal('inventory')
  }

  function closeModal() {
    setModal(null)
    setEditingItem(null)
  }

  async function submitShopping(formData: FormData) {
    const payload = {
      name: String(formData.get('name') ?? ''),
      quantity: Number(formData.get('quantity') ?? 1),
      unit: String(formData.get('unit') ?? 'buc'),
      estimatedPrice: formData.get('price') ? Number(formData.get('price')) : null,
      category: String(formData.get('category') ?? ''),
      store: String(formData.get('store') ?? ''),
    }
    if (await runAction(() => addShoppingItem(payload), 'Produsul a fost adăugat pe listă.')) setModal(null)
  }

  async function handleInvite() {
    setBusy(true)
    setMessage('')
    try {
      const link = await createHouseholdInvite()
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

  async function signOut() {
    await authClient.signOut()
    router.push('/sign-in')
    router.refresh()
  }

  async function handleBellClick() {
    const status = await requestStockNotifications()
    if (status === 'granted') setMessage('Notificările pentru stoc și expirări sunt activate.')
    if (status === 'denied') setMessage('Notificările sunt blocate. Le poți permite din setările browserului.')
    if (status === 'unsupported') setMessage('Acest browser nu acceptă notificările.')
    setView('inventory')
  }

  const firstName = data.user.name.split(' ')[0] || 'bine ai venit'

  return (
    <div className="app-shell">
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
        </nav>
        <div className="sidebar-bottom">
          <div className="family-card"><span className="family-card-icon"><UsersRound size={18} /></span><strong>Casa e mai simplă împreună</strong><p>Invită-i pe cei dragi să țină casa în ordine.</p><button className="family-link" type="button" onClick={handleInvite} disabled={busy}>Invită un membru <ArrowRight size={14} /></button></div>
          <div className="profile-row"><span className="avatar">{firstName.slice(0, 1).toUpperCase()}</span><span className="profile-copy"><strong>{data.user.name}</strong><small>Administrator</small></span><button className="icon-button small" type="button" onClick={signOut} aria-label="Deconectare"><LogOut size={17} /></button></div>
        </div>
      </aside>

      <main className="main-area">
        <header className="topbar">
          <div className="mobile-brand"><a className="brand" href="/" aria-label="CasaSmart"><span className="brand-mark"><span /></span><span>casa<span className="brand-accent">smart</span></span></a></div>
          <div className="breadcrumb"><span>Gospodăria mea</span><span className="breadcrumb-slash">/</span><strong>{viewLabel(view)}</strong></div>
          <div className="topbar-actions"><span className="date-label">{today ? `Astăzi, ${new Intl.DateTimeFormat('ro-RO', { day: 'numeric', month: 'long' }).format(today)}` : ''}</span><InstallAppButton /><button className="icon-button notification-button" aria-label={lowStock.length ? `${lowStock.length} alerte de stoc redus` : 'Notificări'} type="button" onClick={handleBellClick}><Bell size={18} />{lowStock.length > 0 && <span className="notification-dot" />}</button></div>
        </header>

        <div className="page-content">
          {message && <div className="toast-message" role="status"><span>{message}</span><button type="button" className="icon-button small" aria-label="Închide mesajul" onClick={() => setMessage('')}><X size={15} /></button></div>}
          {view === 'overview' && <Overview data={data} lowStock={lowStock} estimatedTotal={estimatedTotal} setView={setView} onAdd={() => setModal('inventory')} onInvite={handleInvite} />}
          {view === 'inventory' && <InventoryView items={filteredInventory} category={category} setCategory={setCategory} query={query} setQuery={setQuery} onAdd={openNewInventory} onEdit={openEditInventory} onConsume={(id) => runAction(() => consumeInventoryItem(id), 'Stocul a fost actualizat.')} onDelete={(id) => runAction(() => deleteInventoryItem(id))} expiringItems={expiringItems} history={data.history} />}
          {view === 'shopping' && <ShoppingView items={data.shopping} onAdd={() => setModal('shopping')} onToggle={(id) => runAction(() => toggleShoppingItem(id))} onDelete={(id) => runAction(() => deleteShoppingItem(id))} total={estimatedTotal} />}
          {view === 'budget' && (
        <>
          <FinanceBudgetView finance={data.finance} />
          <BudgetView items={data.shopping} total={estimatedTotal} />
        </>
      )}
        </div>
      </main>

      <nav className="mobile-nav" aria-label="Navigare mobilă">
        <NavButton icon={House} label="Acasă" active={view === 'overview'} onClick={() => setView('overview')} />
        <NavButton icon={Boxes} label="Inventar" active={view === 'inventory'} onClick={() => setView('inventory')} />
        <NavButton icon={ShoppingBasket} label="Listă" active={view === 'shopping'} onClick={() => setView('shopping')} />
        <NavButton icon={Wallet} label="Buget" active={view === 'budget'} onClick={() => setView('budget')} />
      </nav>

      {modal === 'inventory' && <Modal title={editingItem ? 'Editează produsul' : 'Adaugă în inventar'} description="Ține evidența produselor pe care le ai acasă." onClose={closeModal}><InventoryForm key={editingItem?.id ?? 'new'} initialValues={toFormValues(editingItem)} categories={categories.slice(1)} busy={busy} submitLabel="Salvează produsul" onSubmit={submitInventory} /></Modal>}
      {modal === 'shopping' && <Modal title="Adaugă pe listă" description="Notează ce ai nevoie pentru următoarea cumpărătură." onClose={() => setModal(null)}><form className="modal-form" action={submitShopping}><label>Numele produsului<input name="name" autoFocus required maxLength={100} placeholder="ex. Lapte" /></label><div className="form-two"><label>Cantitate<input name="quantity" type="number" min="0.1" step="0.1" defaultValue="1" required /></label><label>Unitate<select name="unit" defaultValue="buc"><option value="buc">bucăți</option><option value="l">litri</option><option value="kg">kilograme</option><option value="pachet">pachete</option></select></label></div><div className="form-two"><label>Categorie<select name="category" defaultValue="Alimente">{categories.slice(1).map((item) => <option key={item}>{item}</option>)}</select></label><label>Magazin <span className="optional">opțional</span><input name="store" maxLength={60} placeholder="ex. Lidl" /></label></div><label>Preț estimat <span className="optional">RON · opțional</span><input name="price" type="number" min="0" step="0.01" placeholder="0,00" /></label><button className="button button-primary" type="submit" disabled={busy}>{busy ? 'Se adaugă…' : 'Adaugă pe listă'}</button></form></Modal>}
      {modal === 'invite' && <Modal title="Invită familia" description="Trimite acest link membrilor familiei. Este valabil 14 zile." onClose={() => setModal(null)}><div className="invite-content"><div className="invite-url">{inviteLink || 'Se pregătește linkul…'}</div><button className="button button-primary" type="button" onClick={copyInvite} disabled={!inviteLink}><Copy size={16} />Copiază linkul</button><p>Oricine are linkul se poate alătura gospodăriei tale. Distribuie-l doar cu persoane de încredere.</p></div></Modal>}
    </div>
  )
}

function toFormValues(item: InventoryItem | null): InventoryFormValues {
  return {
    name: item?.name ?? '',
    category: item?.category ?? 'Alimente',
    quantity: String(item?.quantity ?? 1),
    unit: item?.unit ?? 'buc',
    minimum: String(item?.minimum ?? 1),
    barcode: item?.barcode ?? '',
    expiresOn: toDateInputValue(item?.expiresAt ?? null),
    storage: item?.storage ?? '',
    store: item?.store ?? '',
  }
}

function groupByStore(items: ShoppingItem[]) {
  const groups = new Map<string, ShoppingItem[]>()
  for (const item of items) {
    const key = item.store?.trim() || 'Fără magazin'
    groups.set(key, [...(groups.get(key) ?? []), item])
  }
  return [...groups.entries()].sort(([a], [b]) => {
    if (a === 'Fără magazin') return 1
    if (b === 'Fără magazin') return -1
    return a.localeCompare(b, 'ro-RO')
  })
}

function viewLabel(view: View) { return ({ overview: 'Prezentare', inventory: 'Inventar', shopping: 'Cumpărături', budget: 'Buget' })[view] }

function NavButton({ icon: Icon, label, active, onClick, count }: { icon: typeof House; label: string; active: boolean; onClick: () => void; count?: number }) {
  return <button className={`nav-item${active ? ' is-active' : ''}`} type="button" onClick={onClick} aria-current={active ? 'page' : undefined}><Icon size={19} strokeWidth={active ? 2.2 : 1.8} /><span>{label}</span>{typeof count === 'number' && count > 0 && <span className="nav-count">{count}</span>}</button>
}

function Overview({ data, lowStock, estimatedTotal, setView, onAdd, onInvite }: { data: DashboardData; lowStock: InventoryItem[]; estimatedTotal: number; setView: (view: View) => void; onAdd: () => void; onInvite: () => void }) {
  const today = useClientToday()
  const firstName = data.user.name.split(' ')[0]
  const progress = data.inventory.length ? Math.round(((data.inventory.length - lowStock.length) / data.inventory.length) * 100) : 100
  return <>
    <section className="welcome-row"><div><p className="eyebrow">{today ? `${new Intl.DateTimeFormat('ro-RO', { weekday: 'long' }).format(today).toLocaleUpperCase('ro-RO')}, O ZI BUNĂ PENTRU ORDINE` : 'O ZI BUNĂ PENTRU ORDINE'}</p><h1>Bună, {firstName} <span className="greeting-period">.</span></h1><p className="welcome-subtitle">Casa ta e în echilibru. Uite ce se întâmplă astăzi.</p></div><button className="button button-primary add-main" type="button" onClick={onAdd}><Plus size={17} />Adaugă produs</button></section>
    <section className="summary-grid" aria-label="Rezumatul gospodăriei">
      <SummaryCard icon={Boxes} label="Produse în casă" value={String(data.inventory.length).padStart(2, '0')} note="în inventarul tău" tone="green" />
      <SummaryCard icon={CircleAlert} label="Stoc redus" value={String(lowStock.length).padStart(2, '0')} note={lowStock.length ? 'necesită atenție' : 'totul este în regulă'} tone="amber" onClick={() => setView('inventory')} />
      <SummaryCard icon={ClipboardList} label="Pe lista de cumpărături" value={String(data.shopping.filter((item) => !item.checked).length).padStart(2, '0')} note="lucruri de luat" tone="blue" onClick={() => setView('shopping')} />
      <SummaryCard icon={Wallet} label="Buget estimat" value={money.format(estimatedTotal)} note="pentru lista curentă" tone="violet" onClick={() => setView('budget')} />
    </section>
    <button className="panel finance-overview" type="button" onClick={() => setView('budget')}>
      <span className="panel-kicker">BUGETUL LUNII</span>
      <span className="finance-overview-figures">
        <span><small>Cheltuit</small><strong>{money.format(data.finance.totals.expense)}</strong></span>
        <span><small>Diferență</small><strong>{money.format(data.finance.totals.net)}</strong></span>
        <span><small>Sold conturi</small><strong>{money.format(data.finance.totals.accountsBalance)}</strong></span>
      </span>
      <span className="text-button">Vezi finanțele <ArrowRight size={15} /></span>
    </button>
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

function InventoryView({ items, category, setCategory, query, setQuery, onAdd, onEdit, onConsume, onDelete, expiringItems, history }: { items: InventoryItem[]; category: string; setCategory: (category: string) => void; query: string; setQuery: (query: string) => void; onAdd: () => void; onEdit: (item: InventoryItem) => void; onConsume: (id: string) => void; onDelete: (id: string) => void; expiringItems: InventoryItem[]; history: StockEvent[] }) {
  return <section className="content-section"><div className="section-heading"><div><p className="eyebrow">TOT CE AI ACASĂ</p><h1>Inventar</h1><p className="welcome-subtitle">Urmărește produsele și află din timp ce trebuie completat.</p></div><button className="button button-primary" type="button" onClick={onAdd}><Plus size={17} />Adaugă produs</button></div><div className="list-toolbar"><div className="search-field"><Search size={17} /><input aria-label="Caută în inventar" placeholder="Caută un produs..." value={query} onChange={(event) => setQuery(event.target.value)} /></div><div className="category-tabs" role="group" aria-label="Filtrează după categorie">{categories.map((item) => <button key={item} type="button" className={`category-tab${category === item ? ' selected' : ''}`} onClick={() => setCategory(item)}>{item}</button>)}</div></div>{expiringItems.length > 0 && <div className="panel expiry-alert-panel"><div className="panel-heading"><div><span className="panel-kicker">ATENȚIE</span><h2>Produse care expiră</h2></div><span className="shopping-count">{expiringItems.length}</span></div><div className="inventory-list">{expiringItems.map((item) => <InventoryRow key={item.id} item={item} onEdit={() => onEdit(item)} onConsume={() => onConsume(item.id)} onDelete={() => onDelete(item.id)} />)}</div></div>}<div className="panel full-list-panel">{items.length ? <div className="inventory-list">{items.map((item) => <InventoryRow key={item.id} item={item} onEdit={() => onEdit(item)} onConsume={() => onConsume(item.id)} onDelete={() => onDelete(item.id)} />)}</div> : <EmptyState title="Nu am găsit produse" text="Încearcă altă căutare sau adaugă un produs nou." action="Adaugă produs" onClick={onAdd} />}</div><div className="panel history-panel"><div className="panel-heading"><div><span className="panel-kicker">ISTORIC</span><h2>Modificări de stoc</h2></div></div><StockHistory events={history} /></div></section>
}

function InventoryRow({ item, compact = false, onEdit, onConsume, onDelete }: { item: InventoryItem; compact?: boolean; onEdit?: () => void; onConsume?: () => void; onDelete?: () => void }) {
  const low = item.quantity <= item.minimum
  const expiry = getExpiryStatus(item.expiresAt)
  const Icon = categoryIcons[item.category] ?? Package
  return <div className={`inventory-row${compact ? ' compact-row' : ''}`}><span className={`product-icon${low ? ' product-icon-low' : ''}`}><Icon size={18} /></span><span className="product-info"><strong>{item.name}</strong><small>{item.category} <span>·</span> prag minim {item.minimum} {item.unit}</small>{expiry && <span className={`expiry-badge expiry-${expiry.tone}`}>{expiry.label}</span>}</span><span className="quantity-cell"><strong className={low ? 'quantity-low' : ''}>{item.quantity} <small>{item.unit}</small></strong><span className={`stock-label${low ? ' stock-label-low' : ''}`}>{low ? 'Stoc redus' : 'În stoc'}</span></span>{onEdit && <button className="icon-button row-action" type="button" onClick={onEdit} aria-label={`Editează ${item.name}`} title="Editează produsul"><Pencil size={15} /></button>}{onConsume && <button className="icon-button row-action" type="button" onClick={onConsume} aria-label={`Scade o unitate din ${item.name}`} title="Consumă o unitate"><Minus size={15} /></button>}{onDelete && <button className="icon-button row-action delete-action" type="button" onClick={onDelete} aria-label={`Șterge ${item.name}`} title="Șterge produsul"><Trash2 size={15} /></button>}</div>
}

function ShoppingView({ items, onAdd, onToggle, onDelete, total }: { items: ShoppingItem[]; onAdd: () => void; onToggle: (id: string) => void; onDelete: (id: string) => void; total: number }) {
  const pending = items.filter((item) => !item.checked)
  const checked = items.filter((item) => item.checked)
  return <section className="content-section"><div className="section-heading"><div><p className="eyebrow">LISTA FAMILIEI</p><h1>Cumpărături</h1><p className="welcome-subtitle">Tot ce vă trebuie, într-un singur loc.</p></div><button className="button button-primary" type="button" onClick={onAdd}><Plus size={17} />Adaugă pe listă</button></div><div className="shopping-layout"><div className="panel shopping-list-panel"><div className="panel-heading shopping-heading"><div><span className="panel-kicker">DE CUMPĂRAT</span><h2>{pending.length} {pending.length === 1 ? 'produs' : 'produse'}</h2></div><span className="shopping-count">{pending.length} rămase</span></div>{pending.length ? groupByStore(pending).map(([store, group]) => <div className="shopping-group" key={store}><div className="store-group-heading"><span>{store}</span><span>{group.length}</span></div><div className="shopping-items">{group.map((item) => <ShoppingRow key={item.id} item={item} onToggle={() => onToggle(item.id)} onDelete={() => onDelete(item.id)} />)}</div></div>) : <EmptyState title="Lista e goală" text="Adaugă produse sau completează stocurile reduse." action="Adaugă primul produs" onClick={onAdd} />}{checked.length > 0 && <><div className="checked-heading">CUMPĂRATE <span>{checked.length}</span></div><div className="shopping-items checked-items">{checked.map((item) => <ShoppingRow key={item.id} item={item} onToggle={() => onToggle(item.id)} onDelete={() => onDelete(item.id)} />)}</div></>}</div><aside className="panel estimate-card"><span className="panel-kicker">ESTIMARE COȘ</span><strong className="estimate-total">{money.format(total)}</strong><p>Estimare calculată din prețurile pe care le-ai adăugat.</p><div className="estimate-divider" /><div className="estimate-line"><span>Produse pe listă</span><strong>{pending.length}</strong></div><div className="estimate-line"><span>Prețuri cunoscute</span><strong>{pending.filter((item) => item.estimatedPrice).length}</strong></div><div className="estimate-note"><Wallet size={16} /><span>Adaugă prețuri estimate ca să-ți planifici bugetul.</span></div></aside></div></section>
}

function ShoppingRow({ item, onToggle, onDelete }: { item: ShoppingItem; onToggle: () => void; onDelete: () => void }) {
  return <div className={`shopping-row${item.checked ? ' is-checked' : ''}`}><button className="check-control" type="button" onClick={onToggle} aria-label={item.checked ? `Marchează ${item.name} ca necumpărat` : `Marchează ${item.name} ca cumpărat`} aria-pressed={item.checked}>{item.checked && <Check size={13} />}</button><button className="shopping-item-name" type="button" onClick={onToggle}><strong>{item.name}</strong><small>{item.quantity} {item.unit}</small></button>{item.estimatedPrice !== null && <span className="shopping-price">{money.format(item.estimatedPrice * item.quantity)}</span>}<button className="icon-button row-action delete-action" type="button" onClick={onDelete} aria-label={`Șterge ${item.name} de pe listă`}><Trash2 size={15} /></button></div>
}

function BudgetView({ items, total }: { items: ShoppingItem[]; total: number }) {
  const top = items.filter((item) => !item.checked && item.estimatedPrice !== null).sort((a, b) => (b.estimatedPrice ?? 0) - (a.estimatedPrice ?? 0)).slice(0, 5)
  return <section className="content-section"><div className="section-heading"><div><p className="eyebrow">PLANIFICĂ FĂRĂ SURPRIZE</p><h1>Bugetul casei</h1><p className="welcome-subtitle">O privire clară asupra costurilor estimate pentru cumpărături.</p></div></div><div className="budget-grid"><div className="budget-hero"><div className="budget-hero-top"><span className="budget-hero-icon"><Wallet size={19} /></span><span className="budget-period">LISTA CURENTĂ</span></div><p>Estimare cumpărături</p><strong>{money.format(total)}</strong><small>Pe baza prețurilor adăugate de tine</small><div className="budget-hero-bottom"><span><ShoppingBasket size={15} />{items.filter((item) => !item.checked).length} produse rămase</span><span><UsersRound size={15} />Bugetul familiei</span></div></div><div className="panel budget-breakdown"><div className="panel-heading"><div><span className="panel-kicker">DETALII</span><h2>Produse cu preț</h2></div><span className="budget-count">{top.length} produse</span></div>{top.length ? top.map((item) => <div className="budget-row" key={item.id}><span className="budget-row-dot" /><span>{item.name}<small>{item.quantity} {item.unit}</small></span><strong>{money.format((item.estimatedPrice ?? 0) * item.quantity)}</strong></div>) : <div className="budget-empty"><Wallet size={22} /><strong>Bugetul tău începe cu o estimare</strong><p>Adaugă un preț estimat pe lista de cumpărături pentru a vedea costul total.</p></div>}</div></div><p className="disclaimer">Prețurile sunt introduse manual și au rol orientativ. Compararea automată între magazine va fi disponibilă într-o versiune viitoare.</p></section>
}

function EmptyState({ title, text, action, onClick }: { title: string; text: string; action: string; onClick: () => void }) {
  return <div className="empty-state"><span className="empty-icon"><Boxes size={20} /></span><strong>{title}</strong><p>{text}</p><button className="button button-outline" type="button" onClick={onClick}>{action} <ArrowRight size={15} /></button></div>
}

function Modal({ title, description, onClose, children }: { title: string; description: string; onClose: () => void; children: React.ReactNode }) {
  return <div className="modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose() }}><section className="modal-card" role="dialog" aria-modal="true" aria-labelledby="modal-title"><div className="modal-heading"><div><h2 id="modal-title">{title}</h2><p>{description}</p></div><button type="button" className="icon-button" onClick={onClose} aria-label="Închide"><X size={19} /></button></div>{children}</section></div>
}
