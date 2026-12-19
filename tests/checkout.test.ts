import test from 'node:test'
import assert from 'node:assert/strict'
import { Store } from '../src/store.ts'
import { quoteUnits, displayAmount } from '../src/coins.ts'
import { match, observe } from '../src/watch.ts'

const addr = '1'+'A'.repeat(30)
const id = 'b'.repeat(64)
const now = Math.floor(Date.now()/1000)
const q = {orderId:'example', coin:'btc' as const, address:addr, starts:now-100, expires:now+100, units:'5000', tx:null}
const t = {hash:id,units:'5000',blockTime:now-1,confirmations:2}
test('integer conversion and rounding',()=>{
  assert.equal(quoteUnits('btc',500,100000000000),'5000')
  assert.equal(displayAmount(q),'0.00005000')
  assert.equal(quoteUnits('eth',100,3000000),'333333333333333334')
  assert.throws(()=>quoteUnits('btc',-1,3))
})
test('only the exact amount inside the window with enough confirmations',()=>{
  assert.ok(match(q,t,now))
  for (const delta of [{units:'5001'},{units:'4999'},{confirmations:1},{blockTime:now-101},{blockTime:now+101},{hash:'bad'}])
    assert.ok(!match(q,{...t,...delta},now))
})
test('idempotent checkout, address isolation and immutable amount',()=>{
  const store = new Store(':memory:')
  const a = store.issue('a',500,'btc',100000000000,[addr])
  assert.deepEqual(store.issue('a',500,'btc',1,[]),a)
  assert.throws(()=>store.issue('b',500,'btc',123,[addr]))
  assert.throws(()=>store.issue('a',510,'btc',123,[addr]))
  store.close()
})
test('sum only outputs to the assigned address and verify the chain tip',async()=>{
  const read = async (url:string)=> url.endsWith('height')?101:[{txid:id,status:{confirmed:true,block_height:100,block_time:now-1},
    vout:[{scriptpubkey_address:addr,value:3000},{scriptpubkey_address:addr,value:2000},{value:5000}]}]
  assert.equal(await observe(q,read),id)
  assert.equal(await observe({...q,coin:'ltc'},read),null)
  assert.equal(await observe({...q,address:addr+'B'},read),null)
})
test('Tron checks contract, case-sensitive destination, and finalized feed',async()=>{
  const address = 'T'+'B'.repeat(33)
  const invoice = {...q,coin:'usdt_trc20' as const,address}
  const row={transaction_id:id, to:address, type:'Transfer', value:'5000',block_timestamp:(now-1)*1000,
    token_info:{address:'TR7NHqjeKQxGTCi8q8ZY4pL8otSzgjLj6t',decimals:6}}
  const mock = async (url:string)=>{assert.ok(url.includes('only_confirmed=true'));return {success:true,data:[row]}}
  assert.equal(await observe(invoice,mock),id)
  row.to=address.toLowerCase()
  assert.equal(await observe(invoice,mock),null)
  row.to=address
  row.token_info.address='wrong'
  assert.equal(await observe(invoice,mock),null)
})
test('Ethereum requires successful receipt',async()=>{
  process.env.ETHERSCAN_API_KEY = 'fixture'  // Synthetic key for the offline mock
  const invoice={...q,coin:'eth' as const,address:'0x'+'a'.repeat(40)}
  const row={hash:'0x'+id,to:invoice.address,value:'5000',timeStamp:String(now-1),confirmations:'12',isError:'0',txreceipt_status:'0'}
  const read=async()=>({status:'1',result:[row]})
  assert.equal(await observe(invoice,read),null)
  row.txreceipt_status='1'
  assert.equal(await observe(invoice,read),'0x'+id)
})
test('tx replay blocked and failed fulfillment retried', async()=>{
  const initial=globalThis.fetch
  const db=new Store(':memory:')
  const b=addr+'B'
  try {
    db.issue('first',500,'btc',100000000000,[addr])
    db.issue('second',500,'btc',100000000000,[addr,b])
    globalThis.fetch=async url=>Response.json(String(url).endsWith('height')?101:[{txid:id,
      status:{confirmed:true,block_height:100,block_time:db.get('first')!.starts},
      vout:[{scriptpubkey_address:addr,value:5000},{scriptpubkey_address:b,value:5000}]}])
    await db.verify('first')
    await assert.rejects(db.verify('second'))
    assert.deepEqual((await db.reconcile(async()=>{throw Error('outage')})).sort(),['first','second'])
    const sent:string[]=[]
    for(let i=0;i<2;i++) await db.reconcile(async row=>{sent.push(row.orderId)})
    assert.deepEqual(sent,['first'])
  } finally {globalThis.fetch=initial; db.close()}
})

import { checkoutHandler } from '../examples/route.ts'
test('route uses server order and avoids leaking a payment address after settlement', async()=>{
  const db = new Store(':memory:')
  const backup = globalThis.fetch
  const req = new Request('https://example.invalid',{method:'POST', body:'{"usdCents":1}'})
  try {
    const blocked = checkoutHandler(db,async()=>null)
    assert.equal((await blocked(req)).status,403)
    const handler = checkoutHandler(db,async()=>({id:'ex',usdCents:500,coin:'btc',pool:[addr]}))
    globalThis.fetch = async()=>Response.json({bitcoin:{usd:100000,last_updated_at:1}})
    assert.equal((await handler(req)).status,503)
    globalThis.fetch = async()=>Response.json({bitcoin:{usd:100000,last_updated_at:Math.floor(Date.now()/1000)}})
    const res=await handler(req)
    assert.equal(res.headers.get('cache-control'),'private, no-store')
    assert.equal((await res.json()).amount,'0.00005000')
    const read=globalThis.fetch
    globalThis.fetch=async url=>Response.json(String(url).endsWith('height')?101:[{txid:id,
      status:{confirmed:true,block_height:100,block_time:db.get('ex')!.starts},
      vout:[{scriptpubkey_address:addr,value:5000}]}])
    await db.verify('ex')
    globalThis.fetch=read
    assert.deepEqual(await (await handler(req)).json(),{status:'paid'})
  } finally {globalThis.fetch=backup;db.close()}
})
