export const coins = {
  btc: { decimals: 8, confirmations: 2, priceId: 'bitcoin', format: /^(?:bc1[ac-hj-np-z02-9]{25,87}|[13][1-9A-HJ-NP-Za-km-z]{25,34})$/ },
  ltc: { decimals: 8, confirmations: 6, priceId: 'litecoin', format: /^(?:ltc1[ac-hj-np-z02-9]{25,86}|[LM][1-9A-HJ-NP-Za-km-z]{25,34})$/ },
  eth: { decimals: 18, confirmations: 12, priceId: 'ethereum', format: /^0x(?!0{40}$)[a-fA-F0-9]{40}$/ },
  usdt_trc20: { decimals: 6, confirmations: 1, priceId: 'tether', format: /^T[1-9A-HJ-NP-Za-km-z]{33}$/ }
} as const

export type Coin = keyof typeof coins
export type Quote = {
  orderId: string
  coin: Coin
  address: string
  units: string
  starts: number
  expires: number
  tx: string | null
}

export function normalize(coin: Coin, address: string) {
  if (!Object.hasOwn(coins, coin) || !coins[coin].format.test(address) || address.trim() !== address)
    throw Error('Invalid receiving address')
  return coin === 'eth' ? address.toLowerCase() : address
}

// USD cents divided by a USD price scaled to microdollars. Round up once.
export function quoteUnits(coin: Coin, cents: number, microUsd: number): string {
  if (![cents,microUsd].every(x => Number.isSafeInteger(x) && x > 0)) throw Error('Invalid price')
  const scale = 10n ** BigInt(coins[coin].decimals)
  const price = BigInt(microUsd)
  return ((BigInt(cents) * 10000n * scale + price - 1n) / price).toString()
}

export function displayAmount(q: Quote) {
  const d = coins[q.coin].decimals
  const digits = q.units.padStart(d+1,'0')
  return digits.slice(0,-d) + '.' + digits.slice(-d)
}

export async function getJson(url: string, headers: Record<string,string> = {}) {
  const res = await fetch(url, {signal: AbortSignal.timeout(10000), cache:'no-store', redirect:'error', headers})
  if (!res.ok) throw Error('Provider returned HTTP ' + res.status)
  return res.json()
}

export async function price(coin: Coin) {
  const id = coins[coin].priceId
  const data = await getJson('https://api.coingecko.com/api/v3/simple/price?vs_currencies=usd&include_last_updated_at=true&ids='+id)
  const row = data[id]
  const age = Date.now()/1000 - row?.last_updated_at
  if (!(age >= 0 && age <= 300 && typeof row.usd === 'number' && row.usd > 0)) throw Error('Stale or missing rate')
  return Math.round(row.usd * 1e6)
}
