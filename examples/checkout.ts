import { Store } from '../src/store.ts'
import { price, displayAmount, type Coin } from '../src/coins.ts'

// Call from a server-only Next.js Route Handler, after authenticating the customer,
// checking order ownership and locking the cart. Never accept these values from a browser.
export async function checkout(store: Store, order: {id:string, usdCents:number, coin:Coin}, unused:string[]) {
  const rate = await price(order.coin)
  const invoice = store.issue(order.id, order.usdCents, order.coin, rate, unused)
  if (invoice.tx) return { status:'paid' }
  if (Date.now() >= invoice.expires * 1000) return { status:'expired' }
  return { status:'waiting', coin:invoice.coin, address:invoice.address, amount:displayAmount(invoice),
    expiresAt:new Date(invoice.expires * 1000).toISOString(), paid:!!invoice.tx }
}
