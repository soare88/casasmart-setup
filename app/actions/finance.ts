'use server'
import { headers } from 'next/headers'
import { desc,eq } from 'drizzle-orm'
import { auth } from '@/lib/auth'
import { db } from '@/lib/db'
import { householdMembers } from '@/lib/db/schema'
import { setupFinance,writeRow,removeRow,yearRows } from '@/lib/db/finance'
import { labels,parseMoney,type Kind } from '@/lib/finance'
import { validDateOnly } from '@/lib/vehicle-data'

async function context(year:string) {
  if (!/^20\d\d$/.test(year)) throw Error('An invalid.')
  const session=await auth.api.getSession({headers:await headers()})
  if (!session?.user) throw Error('Autentificare necesară.')
  const [member]=await db.select().from(householdMembers).where(eq(householdMembers.userId,session.user.id))
    .orderBy(desc(householdMembers.joinedAt)).limit(1)
  if (!member) throw Error('Gospodărie indisponibilă.')
  await setupFinance()
  return member.householdId
}
export async function getFinance(year:string) {
  return yearRows(await context(year),year)
}
export async function saveFinance(f:FormData) {
  const read=(key:string)=>String(f.get(key)??'').trim()
  const day=read('day'), kind=read('kind') as Kind, note=read('note')
  const category=['limit','expense'].includes(kind)?read('category').replace(/\s+/g,' '):''
  if (!validDateOnly(day)||!Object.hasOwn(labels,kind)||note.length>100||category.length>40||
      (['limit','expense'].includes(kind)&&!category)) throw Error('Date invalide.')
  const year=day.slice(0,4),home=await context(year)
  const plan=['cap','limit','goal'].includes(kind)
  const id=plan?[day.slice(0,7),kind,category.toLocaleLowerCase('ro')].join(':'):read('key')
  if (!plan && !/^[0-9a-f-]{36}$/.test(id)) throw Error('Identificator invalid.')
  await writeRow(home,{id,kind,day,category,note,bani:parseMoney(read('amount')),source:'manual'})
  return yearRows(home,year)
}
export async function deleteFinance(year:string,id:string) {
  const home=await context(year)
  await removeRow(home,id)
  return yearRows(home,year)
}
