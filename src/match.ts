import { coins, type Quote } from './coins.ts'

export type Observation = { hash:string, units:string, blockTime:number, confirmations:number }

export function match(q: Quote, t: Observation, now: number) {
  const prefix = q.coin === 'eth' ? /^0x[\da-fA-F]{64}$/ : /^[\da-fA-F]{64}$/
  return typeof t.hash === 'string' && prefix.test(t.hash) &&
    t.units === q.units && /^[1-9]\d*$/.test(t.units) &&
    Number.isSafeInteger(t.blockTime) && t.blockTime >= q.starts &&
    t.blockTime <= Math.min(now,q.expires) &&
    Number.isSafeInteger(t.confirmations) && t.confirmations >= coins[q.coin].confirmations
}
