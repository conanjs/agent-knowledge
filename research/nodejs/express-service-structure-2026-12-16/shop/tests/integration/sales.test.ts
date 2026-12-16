import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { createInventory } from '../../src/inventory/inventory.ts';
import { freshSchema, seed } from '../support/test-db.ts';

let db: Awaited<ReturnType<typeof freshSchema>>;
before(async () => {
  db = await freshSchema();
  await seed(db.pool);
});
after(() => db.drop());

test('the same event applied twice counts once', async () => {
  const inventory = createInventory({ pool: db.pool });
  const payload = JSON.stringify({ event_id: 'e-1', sku: 'pen', qty: 3, total_cents: 450 });
  assert.deepEqual(await inventory.handleOrderPlaced(payload), { applied: true });
  assert.deepEqual(await inventory.handleOrderPlaced(payload), { applied: false });
  const { rows } = await db.pool.query("SELECT units_sold FROM sales WHERE sku = 'pen'");
  assert.equal(rows[0].units_sold, 3);
});
