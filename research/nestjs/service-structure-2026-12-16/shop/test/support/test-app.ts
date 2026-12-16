import 'reflect-metadata';
import { randomBytes } from 'node:crypto';
import type { AddressInfo } from 'node:net';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import { DataSource } from 'typeorm';
import { ApiModule } from '../../src/api.module';
import { setUpApi } from '../../src/api.setup';
import { migrate } from '../../src/migrate';
import { FakeProvider } from '../fakes/fake-provider';
import { products } from '../fixtures/products';

export interface TestApp {
  readonly url: string;
  readonly dataSource: DataSource;
  readonly provider: FakeProvider;
  close(): Promise<void>;
}

/** Where the test database is: the lab's PostgreSQL unless TEST_DB_* says otherwise. */
const database = {
  DB_HOST: process.env.TEST_DB_HOST ?? '127.0.0.1',
  DB_PORT: process.env.TEST_DB_PORT ?? '56550',
  DB_NAME: process.env.TEST_DB_NAME ?? 'shop',
  DB_USER: process.env.TEST_DB_USER ?? 'postgres',
  DB_PASSWORD: process.env.TEST_DB_PASSWORD ?? 'lab-only-password',
};

/**
 * Starts the real API program for one test file: the same root module and the
 * same setUpApi() as main.ts, a fake payment provider, and a schema of its own
 * with the one migration history applied and the fixture rows inserted.
 * TEST_SHARED_SCHEMA=<name> makes every file use that one schema instead (the
 * lab's "what breaks" variant; the schema must already be migrated and seeded).
 */
export async function startTestApp(): Promise<TestApp> {
  const shared = process.env.TEST_SHARED_SCHEMA;
  const schema = shared ?? `t_${randomBytes(6).toString('hex')}`;
  const provider = new FakeProvider({ declineOver: 1000 });
  const providerUrl = await provider.listen(0);
  // HTTP_PORT only has to be valid: the test listens on a free port it asks the system for.
  const vars = { ...database, DB_SCHEMA: schema, HTTP_PORT: '65535', PAYMENTS_PROVIDER_URL: providerUrl, PAYMENTS_API_KEY: 'sk_test_e2e_only' };

  const moduleRef = await Test.createTestingModule({ imports: [ApiModule.forRoot(vars)] }).compile();
  const app = moduleRef.createNestApplication<NestExpressApplication>({ logger: false });
  const dataSource = app.get(DataSource);
  if (!shared) {
    await dataSource.query(`CREATE SCHEMA "${schema}"`);
    await migrate(vars);
    for (const p of products) {
      await dataSource.query(`INSERT INTO stock (sku, name, on_hand, unit_price_cents) VALUES ($1, $2, $3, $4)`, [p.sku, p.name, p.onHand, p.unitPriceCents]);
    }
  }
  setUpApi(app);
  await app.listen(0, '127.0.0.1');
  const { port } = app.getHttpServer().address() as AddressInfo;
  return {
    url: `http://127.0.0.1:${port}`,
    dataSource,
    provider,
    close: async () => {
      if (!shared) await dataSource.query(`DROP SCHEMA "${schema}" CASCADE`);
      await app.close();
      await provider.close();
    },
  };
}

export async function postJson(url: string, body: unknown): Promise<{ status: number; body: unknown }> {
  const response = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  return { status: response.status, body: await response.json() };
}
