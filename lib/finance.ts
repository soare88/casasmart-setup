export const labels = { cap:'Buget lunar', income:'Venit', expense:'Cheltuială', limit:'Limită pe categorie', goal:'Obiectiv de economisire', saved:'Sumă economisită' }
export type Kind = keyof typeof labels
export type Row = { id:string; kind:Kind; day:string; category:string; note:string; bani:number; source:'manual'|'auto'|'bill' }
export function parseMoney(raw:string) {
  const match = /^(\d{1,8})(?:[,.](\d{1,2}))?$/.exec(raw.trim())
  if (!match) throw Error('Sumă invalidă.')
  const n = Number(match[1])*100 + Number((match[2] || '').padEnd(2,'0'))
  if (!n) throw Error('Introdu o sumă pozitivă.')
  return n
}
export function receiptTotal(text:string) {
  const values = new Set<string>()
  for (const line of text.split(/\r?\n/)) {
    const m = /^\s*(?:total(?:\s+de\s+plat[aă])?|de\s+plat[aă])\s*[:=\-]?\s*(?:ron|lei)?\s*(\d{1,8}[,.]\d{2})\s*(?:ron|lei)?\s*$/i.exec(line)
    if (m) values.add(m[1].replace(',','.'))
  }
  return values.size === 1 ? [...values][0] : ''
}
export function summary(rows:Row[]) {
  const sum = (kind:Kind) => rows.reduce((n,r)=>n+(r.kind===kind?r.bani:0),0)
  const income=sum('income'), cap=sum('cap'), expense=sum('expense'), saved=sum('saved')
  return {income, cap, expense, saved, goal:sum('goal'), available:cap-expense-saved, balance:income-expense-saved}
}
export function warning(used:number, cap:number) {
  if (!cap || used*5<cap*4) return ''
  return used>cap?'Buget depășit':used===cap?'Buget epuizat':'Ai folosit cel puțin 80% din buget'
}
