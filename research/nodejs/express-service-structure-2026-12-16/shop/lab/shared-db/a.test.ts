import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { openPool } from '../../src/platform/db/db.ts';
import { TEST_DATABASE_URL } from '../../tests/support/test-db.ts';

// Two test files that use the same tables of the same database (schema public).
const pool = openPool(TEST_DATABASE_URL);
after(() => pool.end());
test('a: one order after my own setup', async () => {
  await pool.query('TRUNCATE orders, outbox, sales, processed_events, products RESTART IDENTITY CASCADE');
  await pool.query("INSERT INTO products (sku, name, in_stock) VALUES ('pen', 'Pen', 10)");
  await pool.query("INSERT INTO orders (sku, qty, total_cents, payment_token) VALUES ('pen', 1, 100, 'tok')");
  await new Promise((r) => setTimeout(r, 600)); // the code under test takes a moment
  assert.equal((await pool.query('SELECT count(*)::int AS n FROM orders')).rows[0].n, 1);
});
