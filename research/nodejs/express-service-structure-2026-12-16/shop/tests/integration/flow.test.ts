import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { createInventory } from '../../src/inventory/inventory.ts';
import { createOrders } from '../../src/orders/orders.ts';
import { PaymentDeclined } from '../../src/payments/payments.ts';
import { record } from '../../src/platform/outbox/outbox.ts';
import { cents, sku } from '../../src/kernel/kernel.ts';
import { freshSchema, seed } from '../support/test-db.ts';

// A flow across business areas needs several of them, so it lives outside every area folder.
let db: Awaited<ReturnType<typeof freshSchema>>;
before(async () => {
  db = await freshSchema();
  await seed(db.pool);
});
after(() => db.drop());

const count = async (table: string) => Number((await db.pool.query(`SELECT count(*) AS n FROM ${table}`)).rows[0].n);

test('an accepted order writes the order, the stock change and the outbox row together', async () => {
  const inventory = createInventory({ pool: db.pool });
  const orders = createOrders({
    pool: db.pool, stock: inventory, events: { record }, live: { broadcast() {} },
    payments: { authorize: async () => ({ token: 'tok_test' }) },
  });
  await orders.place({ sku: sku('pen'), qty: 2, unitCents: cents(150) });
  assert.equal(await count('orders'), 1);
  assert.equal(await count('outbox'), 1);
  assert.equal((await inventory.product(sku('pen')))?.inStock, 8);
});

test('a declined payment leaves nothing behind', async () => {
  const inventory = createInventory({ pool: db.pool });
  const orders = createOrders({
    pool: db.pool, stock: inventory, events: { record }, live: { broadcast() {} },
    payments: { authorize: async () => { throw new PaymentDeclined(); } },
  });
  await assert.rejects(orders.place({ sku: sku('pen'), qty: 7, unitCents: cents(150) }), PaymentDeclined);
  assert.equal(await count('orders'), 1);
  assert.equal((await inventory.product(sku('pen')))?.inStock, 8);
});
