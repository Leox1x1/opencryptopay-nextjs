import { Store } from '../src/store.ts'
import { checkout } from './checkout.ts'
import type { Coin } from '../src/coins.ts'

export const runtime = 'nodejs'

// Mount by exporting the returned handler as POST in your app/api/checkout/route.ts.
// authorize must check session, CSRF, ownership, and stock and load the locked
// USD price from your server. None of the payment inputs come from request JSON.
export function checkoutHandler(db:Store, authorize:(request:Request)=>Promise<{
  id:string, usdCents:number, coin:Coin, pool:string[]
}|null>) {
  return async function POST(request:Request) {
    const order = await authorize(request)
    if (!order) return new Response(null,{status:403})
    try {
      const result = await checkout(db,order,order.pool)
      return Response.json(result,{headers:{'Cache-Control':'private, no-store'}})
    } catch {
      return Response.json({error:'Payment unavailable'},{status:503})
    }
  }
}
