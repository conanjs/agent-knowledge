// S6: configuration - one loader per program, every problem at once, before listening; and the alternatives.
import { join } from 'node:path';
import { LAB, PG_URL, PORT, REDIS_URL, SHOP, http, report, sleep, start } from './lib.mjs';

const r = report('s6-config', 'S6 Configuration: sections with a prefix, one loader, secrets, and the alternatives');
const refused = (port) => fetch(`http://127.0.0.1:${port}/healthz`).then((res) => `answered ${res.status}`, (e) => `refused (${e.cause?.code})`);

r.h('S6.1 the api with a broken environment: six problems in four sections');
const broken = { HTTP_PORT: String(PORT.api), HTTP_MAX_BODY_BYTES: 'big', DATABASE_POOL_MAX: '0', PAYMENTS_PROVIDER_URL: 'ftp://pay.example', ORDERS_MAX_QTY: '1.5' };
r.log(`environment: ${Object.entries(broken).map(([k, v]) => `${k}=${v}`).join(' ')}   (DATABASE_URL and PAYMENTS_API_KEY are not set)`);
const t0 = performance.now();
r.run('node src/programs/api/main.ts', ['src/programs/api/main.ts'], { cwd: SHOP, env: broken });
r.log(`exited ${Math.round(performance.now() - t0)} ms after the start (one run); GET http://127.0.0.1:${PORT.api}/healthz afterwards: ${await refused(PORT.api)}`);

r.h('S6.2 each program asks only for the sections it composes');
const workerEnv = { DATABASE_URL: PG_URL, REDIS_URL };
r.log('environment: DATABASE_URL and REDIS_URL only');
const worker = start(join(SHOP, 'src/programs/worker/main.ts'), workerEnv);
r.log(`$ node src/programs/worker/main.ts\n${(await worker.waitFor('started'), worker.output.join('\n'))}`);
r.log(`[stopped, exit ${await worker.stop()}]`);
r.run('node src/programs/api/main.ts   # the same environment', ['src/programs/api/main.ts'], { cwd: SHOP, env: workerEnv });

r.h('S6.3 a correct environment: what the api logs about its configuration');
const api = start(join(SHOP, 'src/programs/api/main.ts'), {
  DATABASE_URL: PG_URL, HTTP_PORT: String(PORT.api), PAYMENTS_PROVIDER_URL: 'http://127.0.0.1:56511', PAYMENTS_API_KEY: 'sk_live_51Hx',
});
await api.waitFor('api listening');
r.log(api.output.join('\n'));
r.log(`the log contains the database password: ${api.output.join('\n').includes(':lab@')}; contains the API key: ${api.output.join('\n').includes('sk_live_51Hx')}`);
r.log(`[stopped, exit ${await api.stop()}]`);

r.h('S6.4 which printing paths show a secret (shop/lab/s6-secret.ts)');
r.run('node lab/s6-secret.ts', ['lab/s6-secret.ts'], { cwd: SHOP });

r.h('S6.5 the alternative: process.env read where the value is used (shop/lab/naive/lazy-env-app.ts), PAYMENTS_PROVIDER_URL not set');
const lazy = start(join(SHOP, 'lab/naive/lazy-env-app.ts'), { HTTP_PORT: String(PORT.lazy), NODE_ENV: 'production' });
r.log(`started: ${await lazy.waitFor('lazy api listening')} (${lazy.output.join(' ')})`);
let res = await http('GET', `http://127.0.0.1:${PORT.lazy}/healthz`);
r.log(`GET /healthz -> ${res.status} ${res.text}`);
res = await http('POST', `http://127.0.0.1:${PORT.lazy}/orders`, { sku: 'pen' });
r.log(`POST /orders -> ${res.status} ${res.text.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim()}`);
await sleep(200);
r.log(`what the program printed for it: ${lazy.output.filter((l) => /TypeError|Invalid URL|code:/.test(l)).slice(0, 2).join(' | ')}`);
lazy.child.kill();
await lazy.exited;

r.h('S6.6 the alternative: one global config object filled at import (shop/lab/naive/global-config.ts)');
r.run('node lab/naive/global-main.ts   # line 1 sets ORDERS_MAX_QTY=5, line 2 imports the config module', ['lab/naive/global-main.ts'], { cwd: SHOP });
const tests = (t) => t.split('\n').filter((l) => /^[✔✖] |^ℹ (tests|pass|fail) /.test(l.trim())).filter((l, i, a) => a.indexOf(l) === i).join('\n');
r.run('ORDERS_MAX_QTY=100 node --test lab/naive/global-config.test.ts', ['--test', 'lab/naive/global-config.test.ts'], { cwd: SHOP, env: { ORDERS_MAX_QTY: '100' }, filter: tests });
r.run('ORDERS_MAX_QTY=100 node --test --test-name-pattern="default limit" lab/naive/global-config.test.ts   # the failing test, alone', ['--test', '--test-name-pattern=default limit', 'lab/naive/global-config.test.ts'], { cwd: SHOP, env: { ORDERS_MAX_QTY: '100' }, filter: tests });

r.h('S6.7 libraries: one environment with four problems (alt/config-libs/broken-env.mjs); how many does each report in one run');
for (const lib of ['zod-loader', 'envalid', 'convict', 'dotenv']) r.run(`node alt/config-libs/${lib}.mjs`, [`alt/config-libs/${lib}.mjs`], { cwd: LAB });
r.done();
