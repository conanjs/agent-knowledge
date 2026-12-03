// Security headers, CORS and CSRF protection on Express (NestJS 12.1+ built-ins).
import 'reflect-metadata';
import { Controller, Get, Module, Post } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { call, caseRun, show, versions } from './common.js';

@Controller('items')
class ItemsController {
  @Get() list() { return ['a']; }
  @Post() create() { return { created: true }; }
}
@Module({ controllers: [ItemsController] }) class AppModule {}

const pick = (h: Headers, names: string[]) => Object.fromEntries(names.map((n) => [n, h.get(n)]));
const SEC = ['content-security-policy', 'strict-transport-security', 'x-frame-options', 'x-content-type-options', 'referrer-policy', 'cross-origin-opener-policy', 'x-powered-by'];

async function main() {
  versions('@nestjs/core', '@nestjs/platform-express');
  await caseRun('1. No security headers (baseline)', async () => {
    const app = await NestFactory.create(AppModule, { logger: false });
    await app.listen(0);
    const r = await fetch(`${await app.getUrl()}/items`);
    show('headers', pick(r.headers, SEC));
    await app.close();
  });
  await caseRun('2. app.useSecurityHeaders() with defaults (abortOnError: false)', async () => {
    const app = await NestFactory.create(AppModule, { logger: false, abortOnError: false });
    app.useSecurityHeaders();
    await app.listen(0);
    const base = await app.getUrl();
    show('GET /items headers', pick((await fetch(`${base}/items`)).headers, SEC));
    const nf = await fetch(`${base}/nope`);
    show('GET /nope status and x-frame-options', [nf.status, nf.headers.get('x-frame-options')]);
    try { app.useSecurityHeaders(); } catch (e: any) { show('second call after listen() threw', e.message); }
    await app.close();
  });
  await caseRun('3. Invalid option (abortOnError: false)', async () => {
    const app = await NestFactory.create(AppModule, { logger: false, abortOnError: false });
    try { app.useSecurityHeaders({ hsts: true } as any); } catch (e: any) { show('useSecurityHeaders({ hsts: true }) threw', e.message); }
    await app.close();
  });
  await caseRun('4. CORS: enableCors() without options, then with an origin list', async () => {
    for (const opts of [undefined, { origin: ['https://app.example.test'] }]) {
      const app = await NestFactory.create(AppModule, { logger: false });
      app.enableCors(opts as any);
      await app.listen(0);
      const base = await app.getUrl();
      for (const origin of ['https://app.example.test', 'https://evil.example.test']) {
        const pre = await fetch(`${base}/items`, { method: 'OPTIONS', headers: { Origin: origin, 'Access-Control-Request-Method': 'PUT' } });
        show(`${opts ? 'origin list' : 'no options'}, preflight from ${origin}`, [pre.status, pick(pre.headers, ['access-control-allow-origin', 'access-control-allow-methods'])]);
      }
      await app.close();
    }
  });
  await caseRun('5. app.enableCsrfProtection({ trustedOrigins: ["https://admin.example.test"] })', async () => {
    const app = await NestFactory.create(AppModule, { logger: false });
    app.useSecurityHeaders();
    app.enableCsrfProtection({ trustedOrigins: ['https://admin.example.test'] });
    await app.listen(0);
    const base = await app.getUrl();
    const host = new URL(base).host;
    await call(base, 'POST', '/items', {}, 'no Sec-Fetch-Site, no Origin (server-to-server)');
    await call(base, 'POST', '/items', { headers: { 'Sec-Fetch-Site': 'same-origin' } }, 'Sec-Fetch-Site: same-origin');
    const r = await call(base, 'POST', '/items', { headers: { 'Sec-Fetch-Site': 'cross-site', Origin: 'https://evil.example.test' } }, 'Sec-Fetch-Site: cross-site');
    show('rejected response carries x-frame-options', r.headers.get('x-frame-options'));
    await call(base, 'POST', '/items', { headers: { 'Sec-Fetch-Site': 'same-site', Origin: 'https://sub.example.test' } }, 'Sec-Fetch-Site: same-site');
    await call(base, 'POST', '/items', { headers: { Origin: 'https://evil.example.test' } }, 'Origin only, not matching Host');
    await call(base, 'POST', '/items', { headers: { Origin: `http://${host}` } }, 'Origin only, matching Host');
    await call(base, 'POST', '/items', { headers: { 'Sec-Fetch-Site': 'cross-site', Origin: 'https://admin.example.test' } }, 'cross-site from a trusted origin');
    await call(base, 'GET', '/items', { headers: { 'Sec-Fetch-Site': 'cross-site', Origin: 'https://evil.example.test' } }, 'GET cross-site');
    await app.close();
    const app2 = await NestFactory.create(AppModule, { logger: false, abortOnError: false });
    try { app2.enableCsrfProtection({ trustedOrigin: [] } as any); } catch (e: any) { show('misspelled option threw', e.message); }
    try { app2.enableCsrfProtection({ trustedOrigins: ['https://example.test/'] }); } catch (e: any) { show('origin with a path threw', e.message); }
    await app2.close();
  });
  await caseRun('6. Default abortOnError: useSecurityHeaders() after listen()', async () => {
    process.on('exit', (code) => console.log(`process exit code ${code}`));
    const app = await NestFactory.create(AppModule, { logger: ['error'] });
    await app.listen(0);
    try { app.useSecurityHeaders(); } catch (e: any) { show('threw', e.message); }
    show('still running', true);
    await app.close();
  });
}
main();
