import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { type TestApp, postJson, startTestApp } from './support/test-app';

describe('POST /orders (the whole API program, a schema of its own)', () => {
  let app: TestApp;
  beforeAll(async () => {
    app = await startTestApp();
  });
  afterAll(() => app.close());

  it('places two orders and lists exactly those two', async () => {
    expect(await postJson(`${app.url}/orders`, { sku: 'pen', qty: 2 })).toEqual({ status: 201, body: { id: 1, sku: 'pen', qty: 2, total_cents: 300 } });
    expect((await postJson(`${app.url}/orders`, { sku: 'pen', qty: 3 })).status).toBe(201);
    const listed = (await (await fetch(`${app.url}/orders`)).json()) as unknown[];
    expect(listed).toHaveLength(2);
    expect(await app.dataSource.query(`SELECT on_hand FROM stock WHERE sku = 'pen'`)).toEqual([{ on_hand: 5 }]);
  });

  it('refuses unknown fields with 400 and a declined payment with 402, and keeps the stock', async () => {
    expect((await postJson(`${app.url}/orders`, { sku: 'pen', qty: 1, totalCents: 1 })).status).toBe(400);
    expect(await postJson(`${app.url}/orders`, { sku: 'ink', qty: 2 })).toMatchObject({ status: 402, body: { code: 'payment_declined' } });
    expect(await app.dataSource.query(`SELECT on_hand FROM stock WHERE sku = 'ink'`)).toEqual([{ on_hand: 4 }]);
  });
});
