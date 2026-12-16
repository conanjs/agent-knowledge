// S4: the edges - provider client, migrations, and both programs running together.
import { join } from 'node:path';
import { fakeProvider } from '../shop/tests/support/fake-provider.ts';
import { PG_URL, PORT, REDIS_URL, SHOP, http, report, sleep, start } from './lib.mjs';

const r = report('s4-edges', 'S4 Edges: the payment provider client, the migration history, the api and the worker running together');
r.run('node lab/s4-edges.ts', ['lab/s4-edges.ts'], { cwd: SHOP });

r.h('S4.8 both programs from source (node src/programs/<name>/main.ts), PostgreSQL 56500, Redis 56501, fake provider 56511');
r.run('node lab/tool.ts reset', ['lab/tool.ts', 'reset'], { cwd: SHOP });
const provider = fakeProvider({ limit: 1000 });
await provider.listen(PORT.provider);
const common = { DATABASE_URL: PG_URL };
const api = start(join(SHOP, 'src/programs/api/main.ts'), {
  ...common, HTTP_PORT: String(PORT.api), PAYMENTS_PROVIDER_URL: `http://127.0.0.1:${PORT.provider}`, PAYMENTS_API_KEY: 'sk_test_lab_1234',
});
const worker = start(join(SHOP, 'src/programs/worker/main.ts'), { ...common, REDIS_URL, WORKER_JOB_INTERVAL_MS: '700', WORKER_LOW_STOCK: '6' });
r.log(`api ready: ${await api.waitFor('api listening')}; worker ready: ${await worker.waitFor('started')}`);

const base = `http://127.0.0.1:${PORT.api}`;
const ws = new WebSocket(`ws://127.0.0.1:${PORT.api}/ws`);
const live = [];
let closeCode;
ws.onmessage = (e) => live.push(String(e.data));
ws.onclose = (e) => (closeCode = e.code);
await new Promise((res) => (ws.onopen = res));
const show = async (label, method, path, body) => {
  const res = await http(method, base + path, body);
  r.log(`${label}\n  -> ${res.status} ${res.text.slice(0, 260)}`);
};
await show('POST /orders {"sku":"pen","qty":3,"unit_cents":150}', 'POST', '/orders', { sku: 'pen', qty: 3, unit_cents: 150 });
await show('POST /orders {"sku":"pen","qty":7,"unit_cents":150}   # 1050, above what the provider accepts', 'POST', '/orders', { sku: 'pen', qty: 7, unit_cents: 150 });
await show('POST /orders {"sku":"cup","qty":6,"unit_cents":1}   # 5 in stock', 'POST', '/orders', { sku: 'cup', qty: 6, unit_cents: 1 });
await show('POST /orders {"sku":"pen"}', 'POST', '/orders', { sku: 'pen' });
await show('GET /order-summaries', 'GET', '/order-summaries');
await sleep(1200);
r.log(`WebSocket client received: ${live.join(' ')}`);
r.run('node lab/tool.ts state', ['lab/tool.ts', 'state'], { cwd: SHOP });
r.log(`\nstop the api (IPC message "shutdown", handled like SIGTERM): exit code ${await api.stop()}; WebSocket close code ${await sleep(100).then(() => closeCode)}`);
r.log(`stop the worker: exit code ${await worker.stop()}`);
r.log('\n-- what the api printed');
r.log(api.output.join('\n'));
r.log('\n-- what the worker printed');
r.log(worker.output.join('\n'));
await provider.close();
r.done();
