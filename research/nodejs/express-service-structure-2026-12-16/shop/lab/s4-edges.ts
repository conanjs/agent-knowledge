// S4: the edges - the payment provider client and the migration history.
import { randomBytes } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { runner } from 'node-pg-migrate';
import { cents } from '../src/kernel/kernel.ts';
import { paymentsSection } from '../src/payments/config.ts';
import { createPayments } from '../src/payments/payments.ts';
import type { PaymentsOptions } from '../src/payments/payments.ts';
import { loadConfig } from '../src/platform/config/env.ts';
import { openPool } from '../src/platform/db/db.ts';
import { migrate } from '../src/platform/db/migrate.ts';
import { fakeProvider } from '../tests/support/fake-provider.ts';
import { MIGRATIONS, TEST_DATABASE_URL } from '../tests/support/test-db.ts';

const h = (t: string) => console.log(`\n-- ${t}`);
const PORT = 56511;

// ---------------------------------------------------------------- the provider client
const provider = fakeProvider({ limit: 1000 });
await provider.listen(PORT);
const payments = (vars: Record<string, string>, options?: PaymentsOptions) =>
  createPayments(
    loadConfig({ PAYMENTS_PROVIDER_URL: `http://127.0.0.1:${PORT}`, PAYMENTS_API_KEY: 'sk_test_lab', ...vars }, { payments: paymentsSection }).payments,
    options,
  );
async function attempt(label: string, p: ReturnType<typeof createPayments>, amount: number) {
  const before = { ...provider.state };
  const t0 = performance.now();
  const outcome = await p.authorize(cents(amount)).then(
    (ok) => `returned ${JSON.stringify(ok)}`,
    (err) => `threw ${err.constructor.name}: ${err.message}`,
  );
  console.log(`${label}\n  -> ${outcome}; ${Math.round(performance.now() - t0)} ms; provider saw ${provider.state.calls - before.calls} call(s), made ${provider.state.charges - before.charges} charge(s)`);
}

h('S4.1 the provider answers');
await attempt('authorize(300)', payments({}), 300);
console.log(`  idempotency-key header sent: ${/^[0-9a-f-]{36}$/.test(provider.state.lastKey ?? '')}`);
await attempt('authorize(5000), the provider answers 402 {"error":{"code":"card_declined"}}', payments({}), 5000);

h('S4.2 the provider is slow: it answers after 300 ms, PAYMENTS_TIMEOUT_MS=100, PAYMENTS_ATTEMPTS=3');
provider.state.delayMs = 300;
await attempt('authorize(300)', payments({ PAYMENTS_TIMEOUT_MS: '100' }), 300);
provider.state.delayMs = 0;
await new Promise((r) => setTimeout(r, 350));

h('S4.3 the provider makes the charge and its answer is lost (503 once)');
provider.state.loseNextResponse = true;
await attempt('retry with one Idempotency-Key for all attempts', payments({}), 300);
provider.state.loseNextResponse = true;
await attempt('retry without a key', payments({}, { idempotency: 'none' }), 300);
provider.state.loseNextResponse = true;
await attempt('no retry', payments({}, { retry: false }), 300);
await provider.close();

// ---------------------------------------------------------------- migrations
const pool = openPool(TEST_DATABASE_URL);
const schemas: string[] = [];
const fresh = () => (schemas.push(`m_${randomBytes(5).toString('hex')}`), schemas.at(-1)!);
const perArea = (area: string) => fileURLToPath(new URL(`./migrations-per-area/${area}`, import.meta.url));
const run = (schema: string, dir: string, migrationsTable: string) =>
  runner({ databaseUrl: TEST_DATABASE_URL, dir, direction: 'up', migrationsTable, schema, createSchema: true, advisoryLockMode: 'wait', log: () => {} })
    .then((applied) => `applied ${JSON.stringify(applied.map((m) => m.name))}`, (err) => `failed: ${String(err.message).split('\n')[0]}`);

h('S4.4 one migration history for the one database (shop/migrations, table schema_migrations), run twice');
{
  const s = fresh();
  console.log(`first run : applied ${JSON.stringify(await migrate(TEST_DATABASE_URL, MIGRATIONS, s))}`);
  console.log(`second run: applied ${JSON.stringify(await migrate(TEST_DATABASE_URL, MIGRATIONS, s))}`);
}

h('S4.5 a history per business area (shop/lab/migrations-per-area/{inventory,orders}), each with its own table');
{
  const s = fresh();
  console.log(`orders first    : ${await run(s, perArea('orders'), 'orders_migrations')}`);
  console.log(`inventory, then orders: ${await run(s, perArea('inventory'), 'inventory_migrations')} / ${await run(s, perArea('orders'), 'orders_migrations')}`);
}
h('S4.6 a history per business area, both recorded in one table');
{
  const s = fresh();
  console.log(`inventory: ${await run(s, perArea('inventory'), 'schema_migrations')}`);
  console.log(`orders   : ${await run(s, perArea('orders'), 'schema_migrations')}`);
}

h('S4.7 two migrators at the same moment (two schemas, one database)');
for (const lock of ['fail', 'wait'] as const) {
  const results = await Promise.allSettled([migrate(TEST_DATABASE_URL, MIGRATIONS, fresh(), lock), migrate(TEST_DATABASE_URL, MIGRATIONS, fresh(), lock)]);
  console.log(`advisoryLockMode '${lock}': ${results.map((r) => (r.status === 'fulfilled' ? `applied ${r.value.length}` : `failed: ${r.reason.message}`)).join(' | ')}`);
}
for (const s of schemas) await pool.query(`DROP SCHEMA IF EXISTS ${s} CASCADE`);
await pool.end();
