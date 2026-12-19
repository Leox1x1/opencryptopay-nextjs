import { DatabaseSync } from 'node:sqlite'
import { normalize, quoteUnits, type Coin, type Quote } from './coins.ts'
import { observe } from './watch.ts'

const clock = () => Math.floor(Date.now()/1000)
export type Row = Quote & { cents:number, delivered:number }

export class Store {
  private db: DatabaseSync
  constructor(path:string) {
    this.db = new DatabaseSync(path)
    this.db.exec([
      'PRAGMA busy_timeout=5000',
      'CREATE TABLE IF NOT EXISTS invoices (orderId TEXT PRIMARY KEY, cents INTEGER NOT NULL, coin TEXT NOT NULL, address TEXT NOT NULL, units TEXT NOT NULL, starts INTEGER NOT NULL, expires INTEGER NOT NULL, tx TEXT UNIQUE, delivered INTEGER NOT NULL DEFAULT 0, UNIQUE(coin,address))',
    ].join(';'))
  }

  get(id:string) {
    return this.db.prepare('SELECT * FROM invoices WHERE orderId=?').get(id) as Row|undefined
  }

  // Never recycle an address, including after expiration. No network calls within the lock.
  issue(id:string, cents:number, coin:Coin, microUsd:number, addresses:readonly string[]):Quote {
    if (!/^[a-zA-Z0-9_-]{1,100}$/.test(id)) throw Error('Invalid order identifier')
    const units = quoteUnits(coin,cents,microUsd)
    const starts = clock()
    this.db.exec('BEGIN IMMEDIATE')
    try {
      let row = this.get(id)
      if (row && (row.coin !== coin || row.cents !== cents)) throw Error('Order changed')
      if (!row) {
        const insert = this.db.prepare('INSERT INTO invoices(orderId,cents,coin,address,units,starts,expires) VALUES(?,?,?,?,?,?,?) ON CONFLICT(coin,address) DO NOTHING')
        for (const address of addresses) {
          if (insert.run(id,cents,coin,normalize(coin,address),units,starts,starts+1800).changes) break
        }
        row = this.get(id)
      }
      if (!row) throw Error('No fresh receiving address available')
      this.db.exec('COMMIT')
      return row
    } catch (e) {
      this.db.exec('ROLLBACK')
      throw e
    }
  }

  async verify(id:string) {
    const q = this.get(id)
    if (!q) throw Error('Unknown invoice')
    if (!q.tx) {
      const hash = await observe(q)
      if (hash) this.db.prepare('UPDATE invoices SET tx=? WHERE orderId=? AND tx IS NULL').run(hash,id)
    }
    return this.get(id)!
  }

  // Retry failed delivery. The merchant's callback must deduplicate by orderId.
  async reconcile(deliver:(q:Row)=>Promise<void>) {
    const rows = this.db.prepare('SELECT orderId FROM invoices WHERE delivered=0 AND (tx IS NOT NULL OR expires>=?)').all(clock()-86400)
    const errors:string[] = []
    for (const row of rows) {
      const id = String(row.orderId)
      try {
        const q = await this.verify(id)
        if (!q.tx || q.delivered) continue
        await deliver(q)
        this.db.prepare('UPDATE invoices SET delivered=1 WHERE orderId=? AND tx=?').run(id,q.tx)
      } catch { errors.push(id) }
    }
    return errors
  }

  close() { this.db.close() }
}
