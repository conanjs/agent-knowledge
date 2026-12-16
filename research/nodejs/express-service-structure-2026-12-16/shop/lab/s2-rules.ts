// S2: the rules of the modular monolith, each with the alternative that breaks.
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { z } from 'zod';
import { createInventory } from '../src/inventory/inventory.ts';
import { cents, sku } from '../src/kernel/kernel.ts';
import { CreateOrderRequest } from '../src/orders/http.ts';
import { createOrders } from '../src/orders/orders.ts';
import type { StockTaker } from '../src/orders/orders.ts';
import { PaymentDeclined, createPayments } from '../src/payments/payments.ts';
import { paymentsSection } from '../src/payments/config.ts';
import { loadConfig } from '../src/platform/config/env.ts';
import { openPool } from '../src/platform/db/db.ts';
import { record } from '../src/platform/outbox/outbox.ts';
import { createApp } from '../src/programs/api/app.ts';
import { orderSummaries } from '../src/queries/order-summary.ts';
import { fakeProvider } from '../tests/support/fake-provider.ts';
import { TEST_DATABASE_URL, seed } from '../tests/support/test-db.ts';
import { alsShop } from './naive/als-tx.ts';
import { boundApp } from './naive/bound-handler.ts';

const h = (t: string) => console.log(`\n-- ${t}`);
const pool = openPool(TEST_DATABASE_URL);
const inventory = createInventory({ pool });
const quiet = { broadcast() {} };
const state = async () => {
  const one = async (q: string) => Number((await pool.query(q)).rows[0].n);
  return `orders=${await one('SELECT count(*) AS n FROM orders')} pen in_stock=${await one("SELECT in_stock AS n FROM products WHERE sku = 'pen'")} outbox=${await one('SELECT count(*) AS n FROM outbox')}`;
};
const listen = (app: Parameters<typeof createServer>[1], port: number) =>
  new Promise<ReturnType<typeof createServer>>((resolve) => {
    const s = createServer(app);
    s.listen(port, '127.0.0.1', () => resolve(s));
  });
const stop = (s: ReturnType<typeof createServer>) => new Promise<void>((r) => (s.closeAllConnections(), s.close(() => r())));
const call = async (port: number, method: string, path: string, body?: string, type = 'application/json') => {
  const res = await fetch(`http://127.0.0.1:${port}${path}`, { method, body, headers: body === undefined ? {} : { 'content-type': type } });
  const text = await res.text();
  return `${res.status} ${text.length > 330 ? `${text.slice(0, 330)}...` : text}`;
};

// ---------------------------------------------------------------- rule 2
h('S2.1 rule 2: the interface belongs to the consumer; TypeScript checks the wiring, Node.js does not');
await seed(pool);
{
  const broken = createOrders({
    pool, stock: {} as unknown as StockTaker, events: { record }, live: quiet,
    payments: { authorize: async () => ({ token: 't' }) },
  });
  console.log('createOrders({ stock: {} as unknown as StockTaker, ... }): returned without an error');
  try {
    await broken.place({ sku: sku('pen'), qty: 1, unitCents: cents(150) });
  } catch (err) {
    console.log(`first place(): ${err}`);
  }
  console.log(`after it: ${await state()}`);
}

// ---------------------------------------------------------------- rule 4
h('S2.2 rule 4, the alternative: the request body bound straight to the business type, the business object as the response');
{
  const { app, saved } = boundApp();
  const server = await listen(app, 56513);
  console.log(`POST {"sku":"pen","qty":2}`);
  console.log(`  -> ${await call(56513, 'POST', '/orders', '{"sku":"pen","qty":2}')}`);
  const forged = '{"sku":"pen","qty":"lots","id":999,"totalCents":1,"paymentToken":"tok_forged"}';
  console.log(`POST ${forged}`);
  console.log(`  -> ${await call(56513, 'POST', '/orders', forged)}`);
  console.log(`saved: ${JSON.stringify(saved[1])}`);
  await stop(server);
}

h('S2.3 rule 4: a request DTO and a response DTO (the service: createApp with the real areas, a fake provider that declines above 1000)');
{
  const provider = fakeProvider({ limit: 1000 });
  await provider.listen(56511);
  const { payments: paymentsConfig } = loadConfig(
    { PAYMENTS_PROVIDER_URL: 'http://127.0.0.1:56511', PAYMENTS_API_KEY: 'sk_test_lab' },
    { payments: paymentsSection },
  );
  const orders = createOrders({ pool, stock: inventory, payments: createPayments(paymentsConfig), events: { record }, live: quiet });
  const logged: string[] = [];
  const app = createApp({ orders, ordersConfig: { MAX_QTY: 100 }, db: pool, maxBodyBytes: 1000, log: (e) => logged.push(String(e)) });
  const server = await listen(app, 56512);
  const port = (server.address() as AddressInfo).port;
  const show = async (label: string, body: string, type?: string) => console.log(`${label}\n  -> ${await call(port, 'POST', '/orders', body, type)}`);
  await show('valid: {"sku":"pen","qty":2,"unit_cents":150}', '{"sku":"pen","qty":2,"unit_cents":150}');
  await show('unknown fields: {"sku":"pen","qty":1,"unit_cents":150,"id":999,"total_cents":1,"payment_token":"tok_forged"}', '{"sku":"pen","qty":1,"unit_cents":150,"id":999,"total_cents":1,"payment_token":"tok_forged"}');
  await show('wrong types: {"sku":"PEN!","qty":"2","unit_cents":-1}', '{"sku":"PEN!","qty":"2","unit_cents":-1}');
  await show('over the configured maximum: {"sku":"pen","qty":101,"unit_cents":1}', '{"sku":"pen","qty":101,"unit_cents":1}');
  await show('not JSON: {"sku":"pen",', '{"sku":"pen",');
  await show('a 2000-byte body, limit 1000', JSON.stringify({ sku: 'pen', qty: 1, unit_cents: 1, note: 'x'.repeat(1960) }));
  await show('content-type text/plain', 'sku=pen&qty=1', 'text/plain');
  await show('more than is in stock: {"sku":"pen","qty":50,"unit_cents":1}', '{"sku":"pen","qty":50,"unit_cents":1}');
  await show('declined by the provider: {"sku":"pen","qty":8,"unit_cents":150}', '{"sku":"pen","qty":8,"unit_cents":150}');
  console.log(`GET /nope\n  -> ${await call(port, 'GET', '/nope')}`);
  console.log(`errors the middleware logged (unexpected ones only): ${logged.length}`);
  console.log(`after all of it: ${await state()}`);
  await stop(server);
  await provider.close();
}

h('S2.4 rule 4: z.object against z.strictObject for the same body with one unknown key');
{
  const loose = z.object(CreateOrderRequest.shape);
  const body = { sku: 'pen', qty: 1, unit_cents: 150, total_cents: 1 };
  console.log(`z.object(...).safeParse        -> success=${loose.safeParse(body).success} data=${JSON.stringify(loose.safeParse(body).data)}`);
  const strict = CreateOrderRequest.safeParse(body);
  console.log(`z.strictObject(...).safeParse  -> success=${strict.success} issue=${strict.error?.issues[0]?.code}: ${strict.error?.issues[0]?.message}`);
}

// ---------------------------------------------------------------- rule 5
h('S2.5 rule 5: the coordinator opens the transaction and passes it; the payment is declined after the stock was taken');
{
  await seed(pool);
  const declined = { authorize: async (): Promise<{ token: string }> => { throw new PaymentDeclined(); } };
  const orders = createOrders({ pool, stock: inventory, payments: declined, events: { record }, live: quiet });
  console.log(`before: ${await state()}`);
  await orders.place({ sku: sku('pen'), qty: 3, unitCents: cents(150) }).catch((e) => console.log(`place(pen, 3): ${e.message}`));
  console.log(`explicit tx          : ${await state()}`);
}

h('S2.6 rule 5, the alternative: the transaction in an AsyncLocalStorage, repositories fall back to the pool');
{
  const shop = alsShop(pool);
  for (const [name, run] of [
    ['correct use         ', () => shop.correct('pen', 3, true)],
    ['slip A (call above) ', () => shop.slipOutside('pen', 3, true)],
    ['slip B (batched)    ', () => shop.slipBatched('pen', 3, true, 'evt-1')],
  ] as const) {
    await seed(pool);
    const outcome = await run().then(() => 'accepted', (e: Error) => e.message);
    await new Promise((r) => setTimeout(r, 60));
    console.log(`${name}: place(pen, 3): ${outcome}; ${await state()}`);
  }
  console.log(`store seen by the batcher's timer: ${shop.storeSeenByTimer()}`);
  shop.stop();
}

// ---------------------------------------------------------------- rule 6
h('S2.7 rule 6: a read across areas - one JOIN in src/queries against a loop over two public surfaces');
{
  await seed(pool);
  const accept = { authorize: async () => ({ token: 'tok' }) };
  const orders = createOrders({ pool, stock: inventory, payments: accept, events: { record }, live: quiet });
  for (const s of ['pen', 'cup', 'pen', 'cup', 'pen']) await orders.place({ sku: sku(s), qty: 1, unitCents: cents(100) });

  let from = pool.stats.statements;
  const joined = await orderSummaries(pool, 5);
  console.log(`one JOIN            : ${joined.length} rows, ${pool.stats.statements - from} statement`);

  from = pool.stats.statements;
  const looped = [];
  for (const o of await orders.recent(5)) {
    const product = await inventory.product(o.sku);
    looped.push({ orderId: o.id, sku: o.sku, name: product?.name, qty: o.qty, inStock: product?.inStock });
  }
  console.log(`loop over two areas : ${looped.length} rows, ${pool.stats.statements - from} statements`);
  console.log(`same rows: ${JSON.stringify(joined) === JSON.stringify(looped)}; first row: ${JSON.stringify(joined[0])}`);
}
await pool.end();
