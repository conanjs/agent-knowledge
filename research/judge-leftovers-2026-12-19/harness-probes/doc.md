# Harness probes for eight lab and app claims (2026-12-19)

The probes that back eight claims the knowledge-judge rated `not_checkable` because only a local lab or an app report backed them (`../app-labs-claude/items.json`). `frameworks/knowledge/tools/run-code-harness/run-code-harness.mjs run research/judge-leftovers-2026-12-19/harness-probes 1` extracts each tagged block below into `probes/` and writes `verdicts/round-1.harness.json`. Each probe runs on one of the app runtimes, whose images (`frameworks/knowledge/tools/run-code-harness/images/`) have the exact package versions the claims name built in; the probe itself runs with no network. `README.md` maps each probe to its claims and the doc wording it backs.

## probe-01: TypeORM 1.1.4, raw `UPDATE … RETURNING` on PostgreSQL 18.7

Backs `D1-C2` in `knowledge/nestjs/data/typeorm-module.md`. It prints what `dataSource.query()` and `manager.query()` resolve to for each command, then whether a `rows.length === 0` check holds for an `UPDATE … RETURNING` that matched no row.

```js verify id=probe-01 runtime=typeorm1 expect="stdout:result: UPDATE … RETURNING with no row matched resolved to [[],0], so rows.length === 0 was false"
// TypeORM 1.1.4, pg 8.23.1, PostgreSQL 18.7: what dataSource.query() and manager.query() resolve to for raw SQL.
// The server is the image's own (kb-with-postgres), reached on the Unix socket in /tmp.
const { DataSource } = require('typeorm');
const ds = new DataSource({ type: 'postgres', host: '/tmp', username: 'postgres', database: 'postgres' });
const show = (label, v) => console.log(`${label}: ${JSON.stringify(v)}`);
(async () => {
  await ds.initialize();
  const [{ server_version }] = await ds.query('SHOW server_version');
  console.log(`typeorm ${require('/node_modules/typeorm/package.json').version}, pg ${require('pg/package.json').version}, PostgreSQL ${server_version}`);
  await ds.query('CREATE TABLE t (id int PRIMARY KEY, n int NOT NULL)');
  await ds.query('INSERT INTO t VALUES (1, 0)');
  const none = await ds.query('UPDATE t SET n = n + 1 WHERE id = $1 RETURNING *', [2]);
  show('UPDATE … RETURNING, no row matched', none);
  show('UPDATE … RETURNING, one row', await ds.query('UPDATE t SET n = n + 1 WHERE id = $1 RETURNING *', [1]));
  show('manager.query(UPDATE … RETURNING), one row', await ds.manager.query('UPDATE t SET n = n + 1 WHERE id = $1 RETURNING *', [1]));
  show('INSERT … RETURNING', await ds.query('INSERT INTO t VALUES (2, 0) RETURNING id'));
  show('SELECT', await ds.query('SELECT id, n FROM t ORDER BY id'));
  show('DELETE … RETURNING', await ds.query('DELETE FROM t WHERE id = $1 RETURNING id', [2]));
  await ds.destroy();
  console.log(`result: UPDATE … RETURNING with no row matched resolved to ${JSON.stringify(none)}, so rows.length === 0 was ${none.length === 0}`);
})();
```

## probe-02: pnpm 12.21.0, an unreviewed dependency build

Backs the worked example in Steps 1 of `knowledge/nodejs/pnpm-dependency-build-approval.md` (`D2-P2` is the Summary's copy of it, where a probe backs nothing). The project's only dependency is the image's local tarball `kb-build-fixture` 1.0.0, whose `postinstall` script writes `postinstall-ran` into its package folder; no `allowBuilds` entry covers it.

```js verify id=probe-02 runtime=pnpm12 expect="stdout:result: exit 1, ERR_PNPM_IGNORED_BUILDS printed; require: kb-build-fixture loaded; postinstall ran: false"
// pnpm 12.21.0: `pnpm install` of a project whose only dependency has a postinstall script that allowBuilds does not list.
const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const proj = '/tmp/proj';
fs.mkdirSync(proj, { recursive: true });
fs.writeFileSync(path.join(proj, 'package.json'), JSON.stringify({ name: 'proj', version: '1.0.0', private: true,
  dependencies: { 'kb-build-fixture': 'file:/opt/kb/fixtures/kb-build-fixture-1.0.0.tgz' } }));
console.log(`pnpm ${spawnSync('pnpm', ['--version'], { encoding: 'utf8' }).stdout.trim()}, node ${process.version}`);
const r = spawnSync('pnpm', ['install'], { cwd: proj, encoding: 'utf8' });
console.log(r.stdout + r.stderr);
const pkg = path.join(proj, 'node_modules/kb-build-fixture');
let loaded;
try { loaded = require(pkg); } catch (e) { loaded = `not loaded (${e.code})`; }
const ran = fs.existsSync(pkg) && fs.existsSync(path.join(fs.realpathSync(pkg), 'postinstall-ran'));
console.log(`result: exit ${r.status}, ERR_PNPM_IGNORED_BUILDS ${/ERR_PNPM_IGNORED_BUILDS/.test(r.stdout + r.stderr) ? 'printed' : 'not printed'}; require: ${loaded}; postinstall ran: ${ran}`);
```

## probe-03: next 16.5.2, a Server Component calls a function from a `'use client'` module

Backs `S2`, `S3`, `S5` and `S10` in `knowledge/nextjs/rendering-and-routing/server-and-client-components.md`. It repeats the lab of `research/nextjs/lab-client-function-2026-12-19/` (same four files) and adds `/fixed`, a per-request page that imports the same function from a module without the directive. The one change from the lab is `next.config.js`: Turbopack resolves only files under its root, and the app's `node_modules` links to the image's `/opt/kb/node_modules`, so the root is `/`.

```js verify id=probe-03 runtime=next16 expect="stdout:result: build A exit 1, error on /static; build B exit 0; GET /dynamic 500 with the error logged; GET /fixed 200 tab: b"
// next 16.5.2, react 19.3.1: a Server Component calls a plain function exported from a 'use client' module.
// Build A: a prerendered page (/static) and a per-request page (/dynamic, awaits searchParams) both call it.
// Build B: /static removed; /fixed imports the same function from a module without the directive. Then next start.
const { spawn, spawnSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const app = '/tmp/app';
const next = '/opt/kb/node_modules/next/dist/bin/next';
const write = (f, s) => { fs.mkdirSync(path.dirname(path.join(app, f)), { recursive: true }); fs.writeFileSync(path.join(app, f), s); };
const fn = "export function parseTab(value) {\n  return value === 'b' ? 'b' : 'a'\n}\n";
fs.mkdirSync(app, { recursive: true });
fs.symlinkSync('/opt/kb/node_modules', path.join(app, 'node_modules'));
write('next.config.js', "module.exports = { turbopack: { root: '/' }, outputFileTracingRoot: '/' }\n");
write('lib/tabs.js', "'use client'\n" + fn);
write('lib/tabs-shared.js', fn);
write('app/layout.js', "export default function RootLayout({ children }) {\n  return (<html><body>{children}</body></html>)\n}\n");
write('app/static/page.js', "import { parseTab } from '../../lib/tabs'\nexport default function Page() {\n  return <p>tab: {parseTab('b')}</p>\n}\n");
write('app/dynamic/page.js', "import { parseTab } from '../../lib/tabs'\nexport default async function Page({ searchParams }) {\n  const { tab } = await searchParams\n  return <p>tab: {parseTab(tab)}</p>\n}\n");
write('app/fixed/page.js', "import { parseTab } from '../../lib/tabs-shared'\nexport default async function Page({ searchParams }) {\n  const { tab } = await searchParams\n  return <p>tab: {parseTab(tab)}</p>\n}\n");
const versions = ['next', 'react', 'react-dom'].map((p) => `${p} ${require(`/opt/kb/node_modules/${p}/package.json`).version}`).join(', ');
console.log(`versions: ${versions}, node ${process.version}`);
const MSG = 'Attempted to call parseTab() from the server but parseTab is on the client';
const build = (label) => {
  const r = spawnSync(process.execPath, [next, 'build'], { cwd: app, encoding: 'utf8' });
  const out = r.stdout + r.stderr;
  console.log(`--- ${label}: exit ${r.status}`);
  for (const l of out.split('\n')) if (/prerendering page|Attempted to call|at <unknown>|Export encountered|^[┌├└] |Compiled/.test(l)) console.log(l.trim());
  return { exit: r.status, out };
};
const a = build('build A (/static and /dynamic)');
fs.rmSync(path.join(app, 'app/static'), { recursive: true });
fs.rmSync(path.join(app, '.next'), { recursive: true, force: true });
const b = build('build B (/dynamic and /fixed)');
(async () => {
  let log = '';
  const srv = spawn(process.execPath, [next, 'start', '-H', '127.0.0.1', '-p', '3123'], { cwd: app });
  srv.stdout.on('data', (d) => { log += d; }); srv.stderr.on('data', (d) => { log += d; });
  const res = {};
  for (let i = 0; i < 100 && !/Ready/.test(log); i++) await new Promise((r) => setTimeout(r, 100));
  for (const p of ['/dynamic?tab=b', '/fixed?tab=b']) {
    const r = await fetch(`http://127.0.0.1:3123${p}`);
    const body = (await r.text()).replace(/<!-- -->/g, '');
    res[p] = `${r.status}${body.includes('<p>tab: b</p>') ? ' tab: b' : ''}`;
    console.log(`--- GET ${p}: ${res[p]}`);
  }
  await new Promise((r) => setTimeout(r, 300));
  srv.kill();
  const logged = log.includes(MSG);
  console.log(`--- next start log has the error: ${logged}`);
  console.log(`result: build A exit ${a.exit}, error ${a.out.includes(MSG) ? 'on' : 'not on'} ${(a.out.match(/prerendering page "([^"]+)"/) || [, 'no page'])[1]}; build B exit ${b.exit}; GET /dynamic ${res['/dynamic?tab=b']}${logged ? ' with the error logged' : ''}; GET /fixed ${res['/fixed?tab=b']}`);
})();
```

## probe-04: `@nestjs/authentication` 1.0.0 behind a Next.js 16.5.2 rewrite

Backs `D3-C3` in `knowledge/nestjs/security-and-observability/authentication-and-authorization.md`. `next dev` serves `http://localhost:3000` and rewrites `/api/:path*` to the API on `http://localhost:4000/api/:path*`, as the app did. Every request goes through the rewrite and sends `Origin` but no `Sec-Fetch-Site`. The API runs twice: with `http://localhost:3000` in `session.trustedOrigins`, then without it. `cookie.secure: false`, as in the app's development setup. A Microsoft Edge run is not repeated: the harness has no browser.

```js verify id=probe-04 runtime=nestauth1 expect="stdout:result: with the entry: sign-in 200, PATCH with no Origin 200, from localhost:3000 200, from evil.example 401; without the entry: sign-in 403, PATCH with no Origin 200, from localhost:3000 401, from evil.example 401"
// @nestjs/authentication 1.0.0 (NestJS 12.6.3) behind `next dev` 16.5.2, which rewrites /api/:path* on
// http://localhost:3000 to the API on http://localhost:4000/api/:path*. Session-cookie writes sent through the rewrite
// with an Origin header (and no Sec-Fetch-Site), with and without the web origin in session.trustedOrigins.
require('reflect-metadata');
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const { Controller, Get, HttpCode, Injectable, Module, Patch, Post, Req } = require('@nestjs/common');
const { NestFactory } = require('@nestjs/core');
const { AuthenticationModule, AuthenticationRegistry, CurrentUser, Public, SessionCookieProvider, SignInService } = require('@nestjs/authentication');
const v = (p) => require(`/node_modules/${p}/package.json`).version;
console.log(`@nestjs/authentication ${v('@nestjs/authentication')}, @nestjs/core ${v('@nestjs/core')}, next ${v('next')}, node ${process.version}`);

// Nest's decorators, applied by hand (no TypeScript compiler in the image).
const method = (cls, key, decorators) => Reflect.decorate(decorators, cls.prototype, key, Object.getOwnPropertyDescriptor(cls.prototype, key));
class SessionAuth extends SessionCookieProvider {
  constructor(registry) { super(); registry.registerProvider(this); }
  validate(session) { return { id: session.userId }; }
}
Reflect.defineMetadata('design:paramtypes', [AuthenticationRegistry], SessionAuth);
Reflect.decorate([Injectable()], SessionAuth);
class AuthController {
  constructor(signIn) { this.signIn = signIn; }
  async in() { await this.signIn.signIn('user-1', { method: 'password' }); return { ok: true }; }
  headers(req) { return { host: req.headers.host, 'x-forwarded-host': req.headers['x-forwarded-host'] }; }
}
Reflect.defineMetadata('design:paramtypes', [SignInService], AuthController);
method(AuthController, 'in', [Post('sign-in'), HttpCode(200)]);
Req()(AuthController.prototype, 'headers', 0);
method(AuthController, 'headers', [Get('headers')]);
Reflect.decorate([Public(), Controller('auth')], AuthController);
class UsersController { me(user) { return { id: user.id }; } }
CurrentUser()(UsersController.prototype, 'me', 0);
method(UsersController, 'me', [Patch('me')]);
Reflect.decorate([Controller('users')], UsersController);
const appModule = (trustedOrigins) => {
  class AppModule {}
  Reflect.decorate([Module({
    imports: [AuthenticationModule.forRoot({ session: { absoluteTtl: '1h', idleTtl: '10m', cookie: { secure: false }, ...(trustedOrigins && { trustedOrigins }) } })],
    controllers: [AuthController, UsersController], providers: [SessionAuth],
  })], AppModule);
  return AppModule;
};

// The web app: the rewrite and a root layout. Turbopack resolves only under its root, so the root is / (node_modules is a link).
const web = '/tmp/web';
fs.mkdirSync(path.join(web, 'app'), { recursive: true });
fs.symlinkSync('/opt/kb/node_modules', path.join(web, 'node_modules'));
fs.writeFileSync(path.join(web, 'next.config.js'), "module.exports = { turbopack: { root: '/' },\n  async rewrites() { return [{ source: '/api/:path*', destination: 'http://localhost:4000/api/:path*' }] } }\n");
fs.writeFileSync(path.join(web, 'app/layout.js'), 'export default function RootLayout({ children }) { return <html><body>{children}</body></html> }\n');

const send = async (method, p, headers) => {
  const r = await fetch(`http://localhost:3000${p}`, { method, headers });
  return { status: r.status, cookie: (r.headers.get('set-cookie') ?? '').split(';')[0] };
};
(async () => {
  let log = '';
  const next = spawn(process.execPath, ['/opt/kb/node_modules/next/dist/bin/next', 'dev', '-p', '3000'], { cwd: web });
  next.stdout.on('data', (d) => { log += d; }); next.stderr.on('data', (d) => { log += d; });
  for (let i = 0; i < 300 && !/Ready/.test(log); i++) await new Promise((r) => setTimeout(r, 100));
  const results = [];
  for (const trusted of [['http://localhost:3000'], null]) {
    const api = await NestFactory.create(appModule(trusted), { logger: ['error'] });
    api.setGlobalPrefix('api');
    await api.listen(4000);
    if (trusted) console.log(`headers the API saw through the rewrite: ${JSON.stringify(await (await fetch('http://localhost:3000/api/auth/headers')).json())}`);
    const signIn = await send('POST', '/api/auth/sign-in', { Origin: 'http://localhost:3000' });
    // When that sign-in is refused, sign in as a client with no Origin (such as curl) to get a session cookie.
    const { cookie } = signIn.cookie ? signIn : await send('POST', '/api/auth/sign-in', {});
    const plain = await send('PATCH', '/api/users/me', { cookie });
    const own = await send('PATCH', '/api/users/me', { cookie, Origin: 'http://localhost:3000' });
    const evil = await send('PATCH', '/api/users/me', { cookie, Origin: 'http://evil.example' });
    console.log(`${trusted ? `trustedOrigins ${JSON.stringify(trusted)}` : 'no trustedOrigins'}: session cookie name ${cookie.split('=')[0] || 'none'}`);
    results.push(`${trusted ? 'with' : 'without'} the entry: sign-in ${signIn.status}, PATCH with no Origin ${plain.status}, from localhost:3000 ${own.status}, from evil.example ${evil.status}`);
    await api.close();
  }
  next.kill();
  console.log(`result: ${results.join('; ')}`);
})();
```
