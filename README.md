# OpenCryptoPay for Next.js

**0.1.0-alpha.1 · TypeScript · Node.js 24 · MIT**

Try an interactive checkout with fictional payments. Then integrate a server-side invoice store and payment verifier into a self-hosted Next.js app. The demo does not collect real funds.

![Local checkout simulator with a $24 order and payment test controls](docs/checkout.png)

## Try it locally

Use Node.js 24.13+ and npm. From this repository root run

```sh
npm ci --ignore-scripts
npm test
npm run check
npm run dev
```

Visit http://127.0.0.1:3000. Choose a network, then try **Underpay**, **Unconfirmed** and **Confirm**. The demo has no live checkout endpoint. It uses a fixed clock, sample amounts and the same matching function as the server. No API keys are needed.

## Integration

1. Use a Node runtime with a persistent local volume and a single application host. The reference store uses Node's experimental built-in SQLite module. Serverless ephemeral disks and Edge runtimes are unsupported. For multi-host deployments implement durable reservations and unique claims in a shared transactional database.
2. See [examples/route.ts](examples/route.ts). Supply an authenticated order lookup. Check ownership, CSRF, rate limits and eligibility, then load immutable order ID, USD cents, coin and fresh public addresses from trusted storage. Never take the order total or recipient from a browser.
3. Mount the returned POST handler in your own app. Never expose the database file under public/. Use .env.example for optional provider credentials. Keep secrets out of client components.
4. Run one trusted worker periodically, using the same database file. In the delivery callback recheck customer, order state, currency and total. Use orderId as an idempotency key and save completion durably before returning. Run only one worker at a time. Retried callbacks are expected after a crash.

```ts
import { Store } from './src/store.ts'

const db = new Store('/var/lib/my-store/invoices.sqlite')
try {
  const failed = await db.reconcile(async invoice => {
    await fulfillOnce(invoice.orderId, invoice.tx!)
  })
  if (failed.length) console.warn('Payments requiring review', failed.length)
} finally {
  db.close()
}
```

Implement fulfillOnce inside your application. Store.issue refuses changes to an existing invoice. A stable checkout ID returns its original quote. Display the UTC deadline and hide payment instructions after expiry or payment. A worker can still detect timely transfers for 24 hours after expiry.

## Supported paths

| Asset | Source | Acceptance |
| --- | --- | --- |
| BTC | Blockstream Esplora | 2 confirmations |
| LTC | Litecoin Space | 6 confirmations |
| ETH | Etherscan V2, chain 1 | Successful normal transfer, 12 confirmations, API key required |
| USDT TRC20 | TronGrid | Confirmed-only Transfer for the pinned mainnet contract |

Prices use CoinGecko USD quotes rounded to microdollars. Settlement uses integer units. Each address is dedicated to one invoice. Provision and verify fresh addresses externally. A unique transaction hash can be claimed once. A batched transaction settling several invoices requires manual review.

**Staging only.** The demo and automated fixtures exercise application logic. Live explorers, funds and merchant delivery require separate verification. See [security checklist](SECURITY.md) and [contributing](CONTRIBUTING.md).
