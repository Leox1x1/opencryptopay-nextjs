'use client'
import { useState } from 'react'
import { coins, displayAmount, quoteUnits, type Coin } from '../src/coins'
import { match } from '../src/match'

const fixtures = {
  btc: ['BTC','Bitcoin',100000, '₿'],
  eth: ['ETH','Ethereum',2500, 'Ξ'],
  ltc: ['LTC','Litecoin',80, 'Ł'],
  usdt_trc20: ['USDT','TRON · TRC20',1, '₮']
} as const
const sample = { orderId:'LAB-1042', address:'DEMO ONLY', starts:10, expires:1810, tx:null }
export default function Demo() {
  const [coin, select] = useState<Coin>('btc')
  const [mode, set] = useState<'waiting'|'short'|'pending'|'confirmed'>('waiting')
  const [unit,network,rate] = fixtures[coin]
  const invoice = {...sample,coin,units:quoteUnits(coin, 2400, rate*1000000)}
  const required = coins[coin].confirmations
  const paid = mode !== 'waiting' && match(invoice, {
    hash:(coin==='eth'?'0x':'')+'f'.repeat(64), blockTime:120,
    units:String(BigInt(invoice.units)-(mode==='short'?1n:0n)),
    confirmations:mode==='pending'?0:required
  },130)
  return <main>
    <header><strong><b>◈</b> OpenCryptoPay</strong><span className="tag">SANDBOX</span></header>
    <article>
      <section className="summary">
        <div className="caption">ORDER · LAB-1042</div>
        <h1>$24.00 <small>USD</small></h1>
        <p>Digital field guide <span>× 1</span></p>
        <div className="space"/>
        <aside>Local simulation<br/>No funds move. All rates and transactions are examples.</aside>
      </section>
      <section>
        <h2>Choose a network</h2>
        <div className="assets">{(Object.keys(fixtures) as Coin[]).map(k=>
          <button key={k} aria-pressed={coin===k} onClick={()=>{select(k);set('waiting')}}>
            <i className={k}>{fixtures[k][3]}</i>{fixtures[k][0]}</button>)}</div>
        <div className="quote">
          <div className="caption">EXACT AMOUNT · {network}</div>
          <strong>{displayAmount(invoice)} {unit}</strong>
          <div role="status">{paid?'✓ Payment confirmed':mode==='short'?'Amount mismatch · order held':mode==='pending'?'Waiting for confirmation':'Awaiting payment'}</div>
        </div>
        <h3>Test the verifier</h3>
        <div className="actions">
          <button onClick={()=>set('short')}>Underpay</button>
          <button onClick={()=>set('pending')}>Unconfirmed</button>
          <button className="primary" onClick={()=>set('confirmed')}>Confirm</button>
        </div>
        <button className="reset" onClick={()=>set('waiting')}>Reset simulation</button>
      </section>
    </article>
    <footer>OpenCryptoPay · Developer preview</footer>
  </main>
}
