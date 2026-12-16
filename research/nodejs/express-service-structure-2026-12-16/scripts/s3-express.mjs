// S3: the points specific to Express 5.
import { join } from 'node:path';
import { PG_URL, SHOP, http, report, start } from './lib.mjs';

const r = report('s3-express', 'S3 Express 5: the application factory, errors from async handlers, express.json, shutdown, a slow WebSocket client');
const PORT = 56513;
const url = `http://127.0.0.1:${PORT}`;
const short = (t, n = 300) => (t.length > n ? `${t.slice(0, n)}...` : t).replace(/\n\s*/g, ' | ');
const failures = (t) => t.split('\n').filter((l) => /^[✔✖ℹ] |ECONNREFUSED|EADDRINUSE|code: '/.test(l.trim()) && !/duration|suites|cancelled|skipped|todo/.test(l)).join('\n');

r.h('S3.1 a module-level app (shop/lab/naive/module-app.ts): importing it connects and listens');
r.run('DATABASE_URL=postgres://...@127.0.0.1:56549/shop PORT=56514 node --test lab/naive/module-app.a.test.ts   # nothing listens on 56549', ['--test', 'lab/naive/module-app.a.test.ts'], { cwd: SHOP, env: { DATABASE_URL: 'postgres://postgres:lab@127.0.0.1:56549/shop', PORT: '56514' }, filter: failures });
r.run('DATABASE_URL=<the lab database> PORT=56514 node --test lab/naive/module-app.a.test.ts lab/naive/module-app.b.test.ts   # two test files, each imports the module', ['--test', 'lab/naive/module-app.a.test.ts', 'lab/naive/module-app.b.test.ts'], { cwd: SHOP, env: { DATABASE_URL: PG_URL, PORT: '56514' }, filter: failures });

r.h('S3.2 the application factory (shop/src/programs/api/app.ts): a test builds the app from stubs');
r.run('node --test src/programs/api/app.test.ts   # no DATABASE_URL, no provider', ['--test', 'src/programs/api/app.test.ts'], { cwd: SHOP, filter: failures });

async function probe(env, steps) {
  const p = start(join(SHOP, 'lab/probe-app.ts'), { PORT: String(PORT), ...env });
  await p.waitFor('probe listening');
  for (const [label, fn] of steps) {
    try {
      const res = await fn();
      r.log(`${label}\n  -> ${res.status} ${res.type.split(';')[0]}: ${short(res.text)}`);
    } catch (err) {
      r.log(`${label}\n  -> request failed: ${err.cause?.code ?? err.message}`);
    }
  }
  return p;
}
const stopProbe = async (p) => {
  if (p.child.exitCode === null) p.child.kill();
  return p.exited;
};

r.h('S3.3 a rejected promise in an async handler (shop/lab/probe-app.ts, GET /rejects throws inside an async function)');
r.log('-- no error middleware of our own, NODE_ENV not set');
let p = await probe({ ERRORS: 'default' }, [['GET /rejects', () => http('GET', `${url}/rejects`)]]);
await stopProbe(p);
r.log('-- no error middleware of our own, NODE_ENV=production');
p = await probe({ ERRORS: 'default', NODE_ENV: 'production' }, [['GET /rejects', () => http('GET', `${url}/rejects`)]]);
await stopProbe(p);
r.log("-- the service's error middleware (platform/http/http.ts, problemHandler)");
p = await probe({ ERRORS: 'problem' }, [['GET /rejects', () => http('GET', `${url}/rejects`)]]);
r.log(`  program output: ${p.output.filter((l) => l.startsWith('logged')).join(' ')}`);
r.log('-- a promise the handler neither returned nor awaited (GET /floating)');
try {
  const res = await http('GET', `${url}/floating`);
  r.log(`GET /floating\n  -> ${res.status} ${res.text}`);
} catch (err) {
  r.log(`GET /floating -> ${err.message}`);
}
const code = await Promise.race([p.exited, new Promise((res) => setTimeout(() => res('still running'), 2000))]);
r.log(`  the process afterwards: exit code ${code}`);
r.log(p.output.filter((l) => /Error: rejected|^Node\.js|throw|\^/.test(l)).slice(0, 4).map((l) => `  ${l}`).join('\n'));
await stopProbe(p);

r.h('S3.4 express.json({ limit: 1000 }): what the error object carries (ERRORS=report prints its fields)');
p = await probe({ ERRORS: 'report' }, [
  ['POST /body, 1998 bytes of JSON', () => http('POST', `${url}/body`, JSON.stringify({ sku: 'pen', note: 'x'.repeat(1975) }))],
  ['POST /body, body {"sku":', () => http('POST', `${url}/body`, '{"sku":')],
  ['POST /body, body "pen" (valid JSON, not an object or array)', () => http('POST', `${url}/body`, '"pen"')],
  ['POST /body, content-type text/plain, body sku=pen', () => http('POST', `${url}/body`, 'sku=pen', { 'content-type': 'text/plain' })],
  ['POST /body, {"sku":"pen"}', () => http('POST', `${url}/body`, '{"sku":"pen"}')],
]);
await stopProbe(p);

r.h('S3.5 shutdown: server.close() with an in-flight request, a keep-alive connection and an open WebSocket (shop/lab/s3-shutdown.ts)');
r.run('node lab/s3-shutdown.ts', ['lab/s3-shutdown.ts'], { cwd: SHOP });

r.h('S3.6 a WebSocket client that stops reading (shop/lab/s3-slow-client.ts); timings are one run on one machine');
r.run('HUB=naive node lab/s3-slow-client.ts', ['lab/s3-slow-client.ts'], { cwd: SHOP, env: { HUB: 'naive' } });
r.run('HUB=bounded node lab/s3-slow-client.ts', ['lab/s3-slow-client.ts'], { cwd: SHOP, env: { HUB: 'bounded' } });
r.done();
