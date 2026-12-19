# Browser probes: the session cookie behind a Next.js Proxy check (2026-12-19)

The probes of the `browser1` runtime's first run. `frameworks/knowledge/tools/run-code-harness/run-code-harness.mjs run research/judge-leftovers-2026-12-19/browser-probe-claude 1` extracts each tagged block below into `probes/` and writes `verdicts/round-1.harness.json`. Both run in the image `kb-probe-browser1:1.66.1` (`frameworks/knowledge/tools/run-code-harness/images/browser1.Dockerfile`), which has the exact package versions built in; the probe itself runs with no network. `README.md` maps the probes to the claim and the doc wording they back.

## probe-05: the cookie a browser stores, and a Proxy check for it

Backs `D3-C6` in `knowledge/nestjs/security-and-observability/authentication-and-authorization.md`. As in the app, `next dev` 16.5.2 serves `http://localhost:3000` and rewrites `/api/:path*` to `@nestjs/authentication` 1.0.0 on `http://localhost:4000/api/:path*`, with `http://localhost:3000` in `session.trustedOrigins`. Playwright's Chromium opens the sign-in page and signs in with `fetch`, then opens three private pages. A Proxy guards them and checks only that a cookie with an accepted name exists, as the app's `src/proxy.ts` does: `__Host-sid` or `sid` (the app's list), only `__Host-sid`, only `sid`. It redirects to `/sign-in` when none is there. The API runs twice: with `cookie.secure: false` (the app's development setting), then with the default cookie settings. A fresh browser context each time, so no cookie carries over.

```js verify id=probe-05 runtime=browser1 expect="stdout:result: cookie.secure false: sign-in 200, browser stored sid; Proxy accepting __Host-sid or sid: opened (200), only __Host-sid: redirected to /sign-in, only sid: opened (200); default cookie settings: sign-in 200, browser stored __Host-sid (Secure); Proxy accepting __Host-sid or sid: opened (200), only __Host-sid: opened (200), only sid: redirected to /sign-in"
// A browser signs in to @nestjs/authentication 1.0.0 (NestJS 12.6.3) through a `next dev` 16.5.2 rewrite, as the app
// did: the page is on http://localhost:3000 and /api/:path* goes to the API on http://localhost:4000/api/:path*. Then it
// opens pages behind a Proxy that checks only that a session cookie exists, under three lists of accepted names. The
// API runs twice: with cookie.secure: false (the app's development setting), then with the default.
require('reflect-metadata');
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');
const { Controller, HttpCode, Injectable, Module, Post, Req } = require('@nestjs/common');
const { NestFactory } = require('@nestjs/core');
const { AuthenticationModule, AuthenticationRegistry, Public, SessionCookieProvider, SignInService } = require('@nestjs/authentication');
const v = (p) => require(`/node_modules/${p}/package.json`).version;

// Nest's decorators, applied by hand (no TypeScript compiler in the image).
class SessionAuth extends SessionCookieProvider {
  constructor(registry) { super(); registry.registerProvider(this); }
  validate(session) { return { id: session.userId }; }
}
Reflect.defineMetadata('design:paramtypes', [AuthenticationRegistry], SessionAuth);
Reflect.decorate([Injectable()], SessionAuth);
let seen = {};
class AuthController {
  constructor(signIn) { this.signIn = signIn; }
  async in(req) {
    seen = { origin: req.headers.origin, 'sec-fetch-site': req.headers['sec-fetch-site'] };
    await this.signIn.signIn('user-1', { method: 'password' });
    return { ok: true };
  }
}
Reflect.defineMetadata('design:paramtypes', [SignInService], AuthController);
Req()(AuthController.prototype, 'in', 0);
Reflect.decorate([Post('sign-in'), HttpCode(200)], AuthController.prototype, 'in', Object.getOwnPropertyDescriptor(AuthController.prototype, 'in'));
Reflect.decorate([Public(), Controller('auth')], AuthController);
const appModule = (secure) => {
  class AppModule {}
  Reflect.decorate([Module({
    imports: [AuthenticationModule.forRoot({ session: { absoluteTtl: '1h', idleTtl: '10m', trustedOrigins: ['http://localhost:3000'], ...(secure === false && { cookie: { secure: false } }) } })],
    controllers: [AuthController], providers: [SessionAuth],
  })], AppModule);
  return AppModule;
};

// The web app: the rewrite, a sign-in page, a private page, and the Proxy. Turbopack resolves only under its root, so the
// root is / (node_modules is a link to the image's packages).
const web = '/tmp/web';
const write = (f, s) => { fs.mkdirSync(path.dirname(path.join(web, f)), { recursive: true }); fs.writeFileSync(path.join(web, f), s); };
fs.mkdirSync(web, { recursive: true });
fs.symlinkSync('/opt/kb/node_modules', path.join(web, 'node_modules'));
write('next.config.js', "module.exports = { turbopack: { root: '/' },\n  async rewrites() { return [{ source: '/api/:path*', destination: 'http://localhost:4000/api/:path*' }] } }\n");
write('app/layout.js', 'export default function RootLayout({ children }) { return <html><body>{children}</body></html> }\n');
write('app/sign-in/page.js', 'export default function Page() { return <p id="page">sign-in page</p> }\n');
write('app/private/[gate]/page.js', 'export default async function Page({ params }) { const { gate } = await params; return <p id="page">{`private page ${gate}`}</p> }\n');
// The optimistic check: the page opens when a cookie with one of the accepted names exists, else Proxy redirects.
write('proxy.js', `import { NextResponse } from 'next/server'
const accepted = { both: ['__Host-sid', 'sid'], 'host-only': ['__Host-sid'], 'sid-only': ['sid'] }
export function proxy(request) {
  const gate = request.nextUrl.pathname.split('/')[2]
  if ((accepted[gate] ?? []).some((name) => request.cookies.has(name))) return NextResponse.next()
  return NextResponse.redirect(new URL('/sign-in', request.url))
}
export const config = { matcher: '/private/:gate' }
`);

(async () => {
  let log = '';
  const next = spawn(process.execPath, ['/opt/kb/node_modules/next/dist/bin/next', 'dev', '-p', '3000'], { cwd: web });
  next.stdout.on('data', (d) => { log += d; }); next.stderr.on('data', (d) => { log += d; });
  for (let i = 0; i < 300 && !/Ready/.test(log); i++) await new Promise((r) => setTimeout(r, 100));
  const browser = await chromium.launch();
  console.log(`@nestjs/authentication ${v('@nestjs/authentication')}, @nestjs/core ${v('@nestjs/core')}, next ${v('next')}, playwright ${v('playwright')}, chromium ${browser.version()}, node ${process.version}`);
  const results = [];
  for (const secure of [false, true]) {
    const api = await NestFactory.create(appModule(secure), { logger: ['error'] });
    api.setGlobalPrefix('api');
    await api.listen(4000);
    const context = await browser.newContext();
    context.setDefaultTimeout(60000);
    const page = await context.newPage();
    await page.goto('http://localhost:3000/sign-in');
    // The page signs in with fetch, so the browser sets Origin and Sec-Fetch-Site itself.
    const [res] = await Promise.all([page.waitForResponse('**/api/auth/sign-in'), page.evaluate(() => fetch('/api/auth/sign-in', { method: 'POST' }))]);
    const setCookie = ((await res.headerValue('set-cookie')) ?? 'none').replace(/=[^;]+/, '=<value>');
    const stored = (await context.cookies()).map((c) => `${c.name}${c.secure ? ' (Secure)' : ''}`).join(', ') || 'no cookie';
    const label = secure ? 'default cookie settings' : 'cookie.secure false';
    console.log(`${label}: the API saw ${JSON.stringify(seen)}; Set-Cookie: ${setCookie}`);
    const gates = [];
    for (const [gate, accepts] of [['both', '__Host-sid or sid'], ['host-only', 'only __Host-sid'], ['sid-only', 'only sid']]) {
      const r = await page.goto(`http://localhost:3000/private/${gate}`);
      const at = new URL(page.url()).pathname;
      const shown = at === `/private/${gate}` && (await page.textContent('#page')) === `private page ${gate}`;
      gates.push(`${accepts}: ${shown ? `opened (${r.status()})` : at === '/sign-in' ? 'redirected to /sign-in' : `at ${at} (${r.status()})`}`);
    }
    results.push(`${label}: sign-in ${res.status()}, browser stored ${stored}; Proxy accepting ${gates.join(', ')}`);
    await context.close();
    await api.close();
  }
  await browser.close();
  next.kill();
  console.log(`result: ${results.join('; ')}`);
})();
```

## probe-06: the browser1 runtime in the sandbox

Not a claim probe: it shows that the runtime works and that the harness's sandbox holds for it. It starts Playwright's Chromium, renders a page, tries a page outside the container, and reads, from `/proc`, the flags Playwright started the browser with. It also prints the user id, the result of a write outside `/tmp` and the size of `/dev/shm`.

```js verify id=probe-06 runtime=browser1 expect="stdout:result: uid 65534; write to /opt/kb: EROFS; /dev/shm 64 MB; page rendered: rendered; http://1.1.1.1: net::ERR_INTERNET_DISCONNECTED; browser started with --no-sandbox: yes, --disable-dev-shm-usage: yes"
// The browser1 runtime itself: Playwright's Chromium starts and renders a page inside the harness's sandbox, and the
// sandbox holds for it (unprivileged user, read-only root, no route out of the container).
const fs = require('node:fs');
const { chromium } = require('playwright');

(async () => {
  let write;
  try { fs.writeFileSync('/opt/kb/probe-write-test', ''); write = 'written'; } catch (e) { write = e.code; }
  const shm = fs.statfsSync('/dev/shm');
  const browser = await chromium.launch();
  const page = await browser.newPage();
  await page.setContent('<p id="t">rendered</p>');
  const text = await page.textContent('#t');
  let outside;
  try { await page.goto('http://1.1.1.1/', { timeout: 15000 }); outside = 'loaded'; } catch (e) { outside = (e.message.match(/net::\w+/) ?? [e.message.split('\n')[0]])[0]; }
  // The command lines of the browser's processes, read from /proc: the flags Playwright started it with.
  const procs = fs.readdirSync('/proc').filter((p) => /^\d+$/.test(p)).map((p) => {
    try { return fs.readFileSync(`/proc/${p}/cmdline`, 'utf8').split('\0'); } catch { return []; }
  }).filter((a) => /ms-playwright/.test(a[0] ?? ''));
  const has = (f) => (procs.some((a) => a.includes(f)) ? 'yes' : 'no');
  console.log(`playwright ${require('/node_modules/playwright/package.json').version}, chromium ${browser.version()}, browser processes ${procs.length}, main ${procs[0]?.[0]}`);
  await browser.close();
  console.log(`result: uid ${process.getuid()}; write to /opt/kb: ${write}; /dev/shm ${(shm.blocks * shm.bsize) / 1048576} MB; page rendered: ${text}; http://1.1.1.1: ${outside}; browser started with --no-sandbox: ${has('--no-sandbox')}, --disable-dev-shm-usage: ${has('--disable-dev-shm-usage')}`);
})();
```
