import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { type TestApp, postJson, startTestApp } from './support/test-app';

describe('GET /order-summaries (the whole API program, a schema of its own)', () => {
  let app: TestApp;
  beforeAll(async () => {
    app = await startTestApp();
  });
  afterAll(() => app.close());

  it('shows the one order of this file with the stock left', async () => {
    expect((await postJson(`${app.url}/orders`, { sku: 'ink', qty: 1 })).status).toBe(201);
    const summaries = (await (await fetch(`${app.url}/order-summaries`)).json()) as { sku: string; qty: number; inStock: number }[];
    expect(summaries).toHaveLength(1);
    expect(summaries[0]).toMatchObject({ sku: 'ink', qty: 1, inStock: 3 });
  });
});
