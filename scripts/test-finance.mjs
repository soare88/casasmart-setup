import assert from 'node:assert/strict'
import { createServer } from 'node:net'
import { PGlite } from '@electric-sql/pglite'
import { PGLiteSocketServer } from '@electric-sql/pglite-socket'
const probe=createServer()
await new Promise(resolve=>probe.listen(0,'127.0.0.1',resolve))
const port=probe.address().port
await new Promise(resolve=>probe.close(resolve))
const database=await PGlite.create()
const socket=new PGLiteSocketServer({db:database,port,host:'127.0.0.1'})
try{
  await socket.start()
  process.env.DATABASE_URL='postgresql://postgres:postgres@127.0.0.1:'+port+'/postgres'
  const {pool}=await import('../lib/db/index.ts')
  try {
    const {setupFinance,yearRows,writeRow,removeRow}=await import('../lib/db/finance.ts')
    await setupFinance()
    await database.exec(`
      INSERT INTO household_vehicle(id,"householdId",name,fuel,mileage) VALUES ('v','a','Auto','GPL',500);
      INSERT INTO vehicle_journal(id,"vehicleId",kind,date,km,unit,cost,note,"nextDate")
        VALUES ('j','v','fuel','2026-02-01',500,'l',99.90,'','');
      INSERT INTO utility_bill(id,"householdId","userId",provider,"serviceType",amount,"dueDate","billingPeriod",paid,"paidAt")
        VALUES ('u','a','abc','Furnizor','gaz',30.55,'2026-01-02','ian',true,'2025-12-31 23:00:00');`)
    const row={id:'cap',day:'2026-02-01',category:'',note:'',kind:'cap',bani:100}
    await writeRow('a',row)
    await writeRow('a',{...row,bani:500})
    await removeRow('b','cap')
    assert.deepEqual(await yearRows('b','2026'),[])
    assert.deepEqual(await yearRows('a','2025'),[])
    const get=()=>yearRows('a','2026')
    assert.deepEqual((await get()).map(r=>r.bani).sort((a,b)=>a-b),[500,3055,9990])
    assert.equal((await get()).find(r=>r.source==='bill').day,'2026-01-01')
    await database.exec('UPDATE utility_bill SET paid=false; UPDATE vehicle_journal SET cost=50')
    await removeRow('a','cap')
    assert.deepEqual((await get()).map(r=>r.bani),[5000])
    console.log('Finance PostgreSQL OK')
  }finally{await pool.end()}
}finally{await socket.stop();await database.close()}
