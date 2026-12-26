import test from 'node:test'
import assert from 'node:assert/strict'
import {parseMoney,summary,warning,receiptTotal} from '../lib/finance.ts'
test('Buget în bani, fără rotunjiri la adunare',()=>{
  assert.equal(parseMoney('123,4'),12340)
  for(const a of ['0','-1','1.005','Infinity','1e4']) assert.throws(()=>parseMoney(a))
  assert.deepEqual(summary(['cap','income','expense','saved','goal','limit'].map((kind,i)=>({kind,bani:[600000,700000,335000,50000,150000,3000][i]}))),
    {cap:600000,income:700000,expense:335000,saved:50000,goal:150000,available:215000,balance:315000})
})
test('Praguri și buget nedefinit',()=>{
  assert.equal(warning(79,100),'')
  assert.match(warning(80,100),/80%/)
  assert.match(warning(101,100),/depășit/)
  assert.equal(warning(200,0),'')
})
test('Bonul exclude TVA, subtotal și totaluri contradictorii',()=>{
  assert.equal(receiptTotal('SUBTOTAL 11,20\nTOTAL DE PLATĂ 10,20 LEI\nTOTAL TVA 1,20'),'10.20')
  assert.equal(receiptTotal('TOTAL 1,20\nTOTAL 2,00'),'')
  assert.equal(receiptTotal('TOTAL TVA 12.30'),'')
})
