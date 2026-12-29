'use server'
import { randomUUID } from 'node:crypto'
import { desc, eq } from 'drizzle-orm'
import { db } from '@/lib/db'
import { householdMembers, households } from '@/lib/db/schema'
import { setupFinance,writeRow,removeRow,yearRows } from '@/lib/db/finance'
import { labels,parseMoney,type Kind } from '@/lib/finance'
import { validDateOnly } from '@/lib/vehicle-data'
import { getCurrentCasaSmartUser } from '@/lib/current-user'
import { isGuestUserId } from '@/lib/guest-session.mjs'

async function context(year:string) {
  if (!/^20\d\d$/.test(year)) throw Error('An invalid.')
  const user=await getCurrentCasaSmartUser()
  if (!user) throw Error('Sesiunea a expirat. Reîncarcă aplicația și reîncearcă.')
  if (isGuestUserId(user.id)) {
    const home=user.id.slice(6)
    await db.transaction(async tx=>{
      await tx.insert(households).values({id:home,userId:user.id,name:'Casa vizitatorului'}).onConflictDoNothing()
      await tx.insert(householdMembers).values({id:'guest-member:'+home,householdId:home,userId:user.id,role:'owner'}).onConflictDoNothing()
    })
    await setupFinance()
    return home
  }
  const [member]=await db.select().from(householdMembers).where(eq(householdMembers.userId,user.id))
    .orderBy(desc(householdMembers.joinedAt)).limit(1)
  let home=member?.householdId
  if (!home) {
    home=randomUUID()
    await db.insert(households).values({id:home,userId:user.id,name:`Casa ${user.name||'familiei'}`})
    await db.insert(householdMembers).values({id:randomUUID(),householdId:home,userId:user.id,role:'owner'})
  }
  await setupFinance()
  return home
}
export async function getFinance(year:string) {
  return yearRows(await context(year),year)
}
export async function saveFinance(input:Record<string,string>) {
  const read=(key:string)=>String(input?.[key]??'').trim()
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
