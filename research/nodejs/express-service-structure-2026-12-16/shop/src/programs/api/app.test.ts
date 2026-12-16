import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import type { Server } from 'node:http';
import { cents, orderId } from '../../kernel/kernel.ts';
import { createApp } from './app.ts';

// The application factory under test with stubs: no database, no provider, a port of its own.
const PORT = 56520;
let server: Server;
before(() => {
  const app = createApp({
    orders: { place: async (input) => ({ id: orderId(7), sku: input.sku, qty: input.qty, totalCents: cents(300), paymentToken: 'tok_secret' }) },
    ordersConfig: { MAX_QTY: 100 },
    db: { query: async () => ({ rows: [], rowCount: 0 }) },
    maxBodyBytes: 1000,
    log: () => {},
  });
  return new Promise<void>((resolve) => (server = app.listen(PORT, '127.0.0.1', () => resolve())));
});
after(() => new Promise<void>((resolve) => (server.closeAllConnections(), server.close(() => resolve()))));

const post = (body: string, type = 'application/json') =>
  fetch(`http://127.0.0.1:${PORT}/orders`, { method: 'POST', headers: { 'content-type': type }, body });

test('201 and the response DTO', async () => {
  const res = await post('{"sku":"pen","qty":2,"unit_cents":150}');
  assert.equal(res.status, 201);
  assert.equal(await res.text(), '{"id":7,"sku":"pen","qty":2,"total_cents":300}');
});

test('422 names every bad field at once', async () => {
  const res = await post('{"sku":"PEN","qty":0,"unit_cents":"x","id":999}');
  assert.equal(res.status, 422);
  assert.equal((await res.json()).fields.length, 4);
});

test('400 for a body that is not JSON, 415 for another media type', async () => {
  assert.equal((await post('{"sku":')).status, 400);
  assert.equal((await post('sku=pen', 'text/plain')).status, 415);
});
