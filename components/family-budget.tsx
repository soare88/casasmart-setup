'use client'
import {useEffect,useState,useRef} from 'react'
import {getFinance,saveFinance,deleteFinance} from '@/app/actions/finance'
import {labels,receiptTotal,summary,warning,type Row,type Kind} from '@/lib/finance'
import css from './family-budget.module.css'

const fmt=new Intl.NumberFormat('ro-RO',{style:'currency',currency:'RON'})
const money=(n:number)=>fmt.format(n/100)
const keyOf=(s:string)=>s.toLocaleLowerCase('ro')
const months='Ian Feb Mar Apr Mai Iun Iul Aug Sep Oct Noi Dec'.split(' ')
const dateRO=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Bucharest'}).format(new Date())

export function FamilyBudget({guest=false}:{guest?:boolean}){
  const today=dateRO()
  const [month,setMonth]=useState(today.slice(0,7))
  const [kind,setKind]=useState<Kind|null>(null)
  const [data,setData]=useState<Row[]|null>(null)
  const [busy,setBusy]=useState(false)
  const [message,setMessage]=useState('')
  const [reload,setReload]=useState(0)
  const [scan,setScan]=useState('')
  const [amount,setAmount]=useState('')
  const token=useRef('')
  const year=month.slice(0,4)
  useEffect(()=>{
    let active=true
    setData(null)
    getFinance(year).then(rows=>{if(active)setData(rows)}).catch(()=>{if(active)setMessage('Bugetul nu a putut fi încărcat. Verifică sesiunea și reîncearcă.')})
    return ()=>{active=false}
  },[year,reload])
  const rows=(data??[]).filter(r=>r.day.startsWith(month))
  const s=summary(rows)
  const cats=new Map<string,string>()
  rows.forEach(r=>{if(r.category)cats.set(keyOf(r.category),r.category)})
  const annual=months.map((_,i)=>summary((data??[]).filter(r=>Number(r.day.slice(5,7))===i+1)))
  const peak=Math.max(1,...annual.flatMap(a=>[a.income,a.expense]))
  function open(k:Kind|null){
    setKind(k);setMessage('');setScan('');token.current=crypto.randomUUID()
    const old=rows.find(r=>r.kind===k && (k==='cap'||k==='goal'))
    setAmount(old?(old.bani/100).toFixed(2):'')
  }
  async function change(action:()=>Promise<Row[]>){
    setBusy(true);setMessage('')
    try{setData(await action());open(null);setMessage('Modificare salvată.')}
    catch{setMessage('Nu am putut confirma salvarea. Verifică suma, data și conexiunea.')}
    finally{setBusy(false)}
  }
  async function read(file:File){
    setBusy(true);setAmount('');setScan('Se citește bonul…')
    try{
      const {recognizeUtilityBill}=await import('@/lib/utility-bill-ocr')
      const text=await recognizeUtilityBill(file,new AbortController().signal,n=>setScan('Citire '+Math.round(n*100)+'%'))
      const total=receiptTotal(text)
      setAmount(total)
      setScan(total?'Verifică totalul și data înainte de salvare.':'Total neclar. Completează suma manual.')
    }catch{setScan('Imaginea nu a putut fi citită. Introdu suma manual.')}
    finally{setBusy(false)}
  }
  const alert=warning(s.expense+s.saved,s.cap)
  return <section className={css.wrap}>
    <header className={css.row}><h1>Bugetul familiei</h1>
      <input type="month" aria-label="Luna bugetului" min="2000-01" max="2099-12" value={month} disabled={busy}
        onChange={e=>{if(e.target.validity.valid && e.target.value){open(null);setMonth(e.target.value)}}}/>
      <button className="text-button" disabled={busy} onClick={()=>{setMessage('');setReload(x=>x+1)}}>Reîncarcă</button>
    </header>
    {guest && <p>Bugetul este salvat pentru această sesiune. După autentificare îl poți importa în gospodărie.</p>}
    {message && <p role="status">{message}</p>}
    {!data && !message && <p>Se încarcă…</p>}
    {data && <>
    <div className={css.hero}>
      <span>{s.cap?'Disponibil din buget':'Buget lunar'}</span>
      <h2>{s.cap?money(s.available):'Stabilește suma lunii'}</h2>
      {s.cap>0 && <><progress max={s.cap} value={s.expense+s.saved}/><p>Cheltuieli și economii din {money(s.cap)}</p></>}
      {alert && <strong role="alert">{alert}</strong>}
      <button className="button" disabled={busy} onClick={()=>open('cap')}>{s.cap?'Modifică bugetul':'Adaugă buget'}</button>
    </div>
    <div className={css.grid}>{([['Venituri',s.income],['Cheltuieli',s.expense],['Economii',s.saved],['Soldul lunii',s.balance]] as const).map(([label,n])=>
      <div className="panel" key={label}>{label}<strong>{money(n)}</strong></div>)}</div>
    <div className={css.row}>{(Object.keys(labels) as Kind[]).filter(k=>k!=='cap').map(k=>
      <button disabled={busy} key={k} className="button button-primary" onClick={()=>open(k)}>+ {labels[k]}</button>)}</div>
    {kind && <form key={kind+token.current} className="panel utility-card utility-form modal-form" onSubmit={e=>{
      e.preventDefault()
      const f=Object.fromEntries(new FormData(e.currentTarget).entries()) as Record<string,string>
      void change(()=>saveFinance(f))
    }}>
      <h2>{labels[kind]}</h2>
      <input type="hidden" name="kind" value={kind}/><input type="hidden" name="key" value={token.current}/>
      {kind==='expense' && <>
        <label>Scanează bonul (opțional)<input disabled={busy} type="file" accept="image/jpeg,image/png,image/webp" onChange={e=>{const file=e.target.files?.[0];if(file)void read(file)}}/></label>
        <p role="status">{scan}</p>
        <small>Facturile achitate și costurile din Auto apar automat. Nu le introduce din nou.</small>
      </>}
      <label>Sumă (lei)<input required autoFocus name="amount" inputMode="decimal" pattern="[0-9]{1,8}([.,][0-9]{1,2})?" placeholder="0,00" value={amount} disabled={busy} onChange={e=>setAmount(e.target.value)}/></label>
      {['expense','income','saved'].includes(kind)?<label>Data<input name="day" type="date" min={month+'-01'} max={month+'-'+new Date(Number(year),Number(month.slice(5)),0).getDate()} defaultValue={today.startsWith(month)?today:month+'-01'} required/></label>:<input type="hidden" name="day" value={month+'-01'}/>}
      {['expense','limit'].includes(kind) && <label>Categorie<input name="category" list="family-categories" required maxLength={40} placeholder="Alimente"/><datalist id="family-categories">
        {[...new Set(['Alimente','Utilități','Auto','Rate','Diverse',...cats.values()])].map(c=><option key={c} value={c}/>)}</datalist></label>}
      {kind!=='cap' && kind!=='limit' && <label>Descriere<input name="note" maxLength={100} defaultValue={kind==='goal'?rows.find(r=>r.kind==='goal')?.note:''}/></label>}
      {kind==='limit' && <small>O sumă nouă înlocuiește limita categoriei pentru această lună.</small>}
      {kind==='goal' && <small>Un obiectiv pe lună. Înregistrează separat sumele puse deoparte.</small>}
      <div className={css.row}><button className="button button-primary" disabled={busy}>Salvează</button><button type="button" className="text-button" disabled={busy} onClick={()=>open(null)}>Anulează</button></div>
    </form>}
    <section className="panel utility-card"><h2>Cheltuieli pe categorii</h2>
      {!cats.size && <p>Adaugă o limită sau prima cheltuială.</p>}
      {[...cats].map(([key,c])=>{
        const list=rows.filter(r=>keyOf(r.category)===key)
        const used=summary(list).expense, cap=list.find(r=>r.kind==='limit')?.bani??0
        return <div key={key}><div className={css.row}><b>{c}</b><span>{money(used)}{cap?' din '+money(cap)+' · rămas '+money(cap-used):' · fără limită'}</span></div>
          <progress value={used} max={cap||s.expense||1}/><strong role="status">{warning(used,cap)}</strong></div>
      })}
      {s.goal>0 && <div><h3>Economii · {rows.find(r=>r.kind==='goal')?.note}</h3>
        <progress value={s.saved} max={s.goal}/>{money(s.saved)} din {money(s.goal)} {s.saved>=s.goal?'· Obiectiv atins':''}</div>}
    </section>
    <section className="panel utility-card"><h2>{year} · Venituri și cheltuieli</h2>
      <p>Verde pentru venituri, portocaliu pentru cheltuieli. Alege o lună pentru detalii.</p>
      <div className={css.chart}>{annual.map((a,i)=><button key={i} disabled={busy} aria-pressed={Number(month.slice(5))===i+1}
        title={money(a.income)+' / '+money(a.expense)} aria-label={months[i]+' venituri '+money(a.income)+' cheltuieli '+money(a.expense)}
        onClick={()=>{open(null);setMonth(year+'-'+String(i+1).padStart(2,'0'))}}>
        <span><i style={{height:a.income/peak*100+'%'}}/><i style={{height:a.expense/peak*100+'%'}}/></span>{months[i]}</button>)}</div>
    </section>
    <section className="panel utility-card"><h2>Istoric și limite</h2>
      {rows.map(r=><div className={css.item} key={r.source+r.id}>
        <div><b>{r.category || labels[r.kind]} {r.kind==='limit'?'· Limită':''}</b> {r.note}
        <small>{r.day.split('-').reverse().join('.')} · {r.source==='manual'?labels[r.kind]:r.source==='auto'?'Jurnal auto':'Factură achitată'}</small></div>
        <strong>{money(r.bani)}</strong>
        {r.source==='manual' && <button className="text-button" disabled={busy} onClick={()=>{if(confirm('Ștergi această înregistrare din bugetul familiei?'))void change(()=>deleteFinance(year,r.id))}}>Șterge</button>}
      </div>)}
      {!rows.length && <p>Nu ai înregistrări în această lună.</p>}
    </section>
    </>}
  </section>
}
