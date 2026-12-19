import { match, type Observation } from './match.ts'
export { match } from './match.ts'
import { getJson, type Quote } from './coins.ts'

const USDT = 'TR7NHqjeKQxGTCi8q8ZY4pL8otSzgjLj6t'
// Only pass a stored invoice. Requests, callbacks and URL parameters are never evidence.
export async function observe(q: Quote, read = getJson): Promise<string|null> {
  const now = Math.floor(Date.now()/1000)
  const candidates: Observation[] = []
  if (q.coin === 'eth') {
    const key = process.env.ETHERSCAN_API_KEY
    if (!key) throw Error('Missing ETHERSCAN_API_KEY')
    const params = new URLSearchParams({chainid:'1',module:'account',action:'txlist',address:q.address,sort:'desc',page:'1',offset:'50',apikey:key})
    const data = await read('https://api.etherscan.io/v2/api?'+params)
    if (data.message === 'No transactions found') return null
    if (data.status !== '1' || !Array.isArray(data.result)) throw Error('Invalid Etherscan response')
    for (const t of data.result) {
      if (t.to?.toLowerCase() !== q.address || t.isError !== '0' || t.txreceipt_status !== '1') continue
      candidates.push({hash:t.hash, units:t.value, blockTime:Number(t.timeStamp), confirmations:Number(t.confirmations)})
    }
  } else if (q.coin === 'usdt_trc20') {
    const base = 'https://api.trongrid.io/v1/accounts/'+q.address+'/transactions/trc20'
    const apiKey = process.env.TRONGRID_API_KEY
    const res = await read(base+'?only_confirmed=true&only_to=true&limit=50&contract_address='+USDT,
      apiKey ? {'TRON-PRO-API-KEY':apiKey} : {})
    if (res.success !== true || !Array.isArray(res.data)) throw Error('Invalid TronGrid response')
    for (const t of res.data) {
      // One denotes a confirmed-only record. Never estimate confirmations by elapsed time.
      if (t.type !== 'Transfer' || t.to !== q.address || t.token_info?.address !== USDT || t.token_info.decimals !== 6) continue
      candidates.push({hash:t.transaction_id, units:t.value, blockTime:Math.floor(t.block_timestamp/1000), confirmations:1})
    }
  } else {
    const base = q.coin === 'btc' ? 'https://blockstream.info/api' : 'https://litecoinspace.org/api'
    const transactions = await read(base+'/address/'+q.address+'/txs')
    if (!Array.isArray(transactions)) throw Error('Invalid Esplora response')
    if (!transactions.length) return null
    const tip = await read(base+'/blocks/tip/height')
    if (!Number.isSafeInteger(tip) || tip < 1) throw Error('Invalid chain height')
    for (const t of transactions) {
      const height = t.status?.block_height
      if (t.status?.confirmed !== true || !Number.isSafeInteger(height) || height < 1) continue
      let sum = 0n
      for (const output of t.vout) {
        if (output.scriptpubkey_address !== q.address) continue
        if (!Number.isSafeInteger(output.value) || output.value < 0) throw Error('Invalid output')
        sum += BigInt(output.value)
      }
      candidates.push({hash:t.txid,units:String(sum),blockTime:t.status.block_time,confirmations:tip-height+1})
    }
  }
  const hits = candidates.filter(t=>match(q,t,now))
  if (hits.length > 1) throw Error('Multiple matches require manual review')
  return hits[0]?.hash.toLowerCase() ?? null
}
