import { AsyncLocalStorage } from 'node:async_hooks';
import type { Db, Pool } from '../../src/platform/db/db.ts';

// The alternative to passing the transaction: keep it in an AsyncLocalStorage and let every
// repository function ask for "the current connection".
const als = new AsyncLocalStorage<Db>();
export const runInTx = <T>(pool: Pool, fn: () => Promise<T>): Promise<T> => pool.inTx((tx) => als.run(tx, fn));

export function alsShop(pool: Pool) {
  const db = (): Db => als.getStore() ?? pool; // outside a transaction: the pool, silently
  const takeStock = async (sku: string, qty: number) => {
    const { rows } = await db().query('SELECT in_stock FROM products WHERE sku = $1', [sku]);
    if (rows[0].in_stock < qty) throw new Error('out of stock');
    await db().query('UPDATE products SET in_stock = in_stock - $2 WHERE sku = $1', [sku, qty]);
  };
  const insertOrder = (sku: string, qty: number) =>
    db().query("INSERT INTO orders (sku, qty, total_cents, payment_token) VALUES ($1, $2, 0, 'tok')", [sku, qty]);
  const authorize = async (declined: boolean) => {
    if (declined) throw new Error('payment declined');
  };

  // An event writer that batches: rows are queued and written by a timer that started with the program.
  const queue: string[] = [];
  let storeSeenByTimer: unknown = 'not run yet';
  const timer = setInterval(async () => {
    storeSeenByTimer = als.getStore();
    for (let id = queue.shift(); id; id = queue.shift()) {
      await db().query("INSERT INTO outbox (event_id, topic, payload) VALUES ($1, 'orders.placed', '{}')", [id]);
    }
  }, 10);

  return {
    /** Every write inside the callback. */
    correct: (sku: string, qty: number, declined: boolean) =>
      runInTx(pool, async () => {
        await takeStock(sku, qty);
        await authorize(declined);
        await insertOrder(sku, qty);
      }),
    /** Slip A: one call moved above runInTx. It compiles and runs. */
    async slipOutside(sku: string, qty: number, declined: boolean) {
      await takeStock(sku, qty);
      await runInTx(pool, async () => {
        await authorize(declined);
        await insertOrder(sku, qty);
      });
    },
    /** Slip B: a write made inside the callback is carried out by code that started outside it. */
    slipBatched: (sku: string, qty: number, declined: boolean, eventId: string) =>
      runInTx(pool, async () => {
        await takeStock(sku, qty);
        await insertOrder(sku, qty);
        queue.push(eventId); // "record the event in this transaction"
        await new Promise((r) => setTimeout(r, 50));
        await authorize(declined);
      }),
    storeSeenByTimer: () => storeSeenByTimer,
    stop: () => clearInterval(timer),
  };
}
