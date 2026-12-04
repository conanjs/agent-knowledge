import 'reflect-metadata';
import { createServer } from 'node:http';
import { AddressInfo } from 'node:net';
import { Controller, Get, Injectable, Module } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { HttpClient, HttpClientModule, HttpResponseError, HttpTimeoutError, toHttpException } from '@nestjs/http-client';
import { call, CaptureLogger, header, section, tryCase } from './util';

// Upstream stub: counts hits per path.
const hits: Record<string, number> = {};
const upstream = createServer((req, res) => {
  const path = req.url!.split('?')[0];
  hits[path] = (hits[path] ?? 0) + 1;
  const n = hits[path];
  const json = (status: number, body: unknown) => { res.writeHead(status, { 'content-type': 'application/json' }); res.end(JSON.stringify(body)); };
  if (path.startsWith('/v1/cats/')) return json(200, { path: req.url, method: req.method });
  if (path === '/v1/flaky') return n < 3 ? json(503, { error: 'busy' }) : json(200, { ok: true, attempt: n });
  if (path === '/v1/flaky-post') return json(503, { error: 'busy' });
  if (path === '/v1/missing') return json(404, { error: 'no such cat', internal: 'table cats_v2' });
  if (path === '/v1/slow') { setTimeout(() => json(200, { late: true }), 500); return; }
  json(404, {});
});

@Injectable() class Svc { constructor(readonly http: HttpClient) {} }
@Controller('proxy')
class ProxyController {
  constructor(private readonly svc: Svc) {}
  @Get('missing') async missing() { try { return (await this.svc.http.get('/missing')).data; } catch (e) { throw toHttpException(e); } }
  @Get('slow') async slow() { try { return (await this.svc.http.get('/slow', { retry: false })).data; } catch (e) { throw toHttpException(e); } }
  @Get('missing-raw') async missingRaw() { return (await this.svc.http.get('/missing')).data; }
}

async function main() {
  header('http-client', ['@nestjs/http-client']);
  await new Promise<void>((r) => upstream.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${(upstream.address() as AddressInfo).port}`;
  @Module({ imports: [HttpClientModule.register({ baseUrl: `${base}/v1`, timeout: '200ms' })], providers: [Svc], controllers: [ProxyController] })
  class AppModule {}
  const app = await NestFactory.create(AppModule, { logger: new CaptureLogger() });
  await app.listen(0, '127.0.0.1');
  const http = app.get(Svc).http;
  const show = (label: string, e: any) => console.log(`${label}: ${e.constructor.name} status=${e.status} timeoutMs=${e.timeoutMs} message=${e.message}`);

  section("baseUrl '/v1' + relative '/cats', params and query");
  const r = await http.get('/cats/:id', { params: { id: 'a b' }, query: { tag: ['x', 'y'], skip: null } });
  console.log(`status=${r.status} data=${JSON.stringify(r.data)} url=${r.url.replace(base, '<base>')}`);
  section('GET that fails twice with 503, default retry');
  const f = await http.get('/flaky');
  console.log(`status=${f.status} data=${JSON.stringify(f.data)} upstream hits=${hits['/v1/flaky']}`);
  section('POST that fails with 503');
  await tryCase(async () => { await http.post('/flaky-post', { json: { a: 1 } }); }).then(() => {});
  try { await http.post('/flaky-post', { json: { a: 1 } }); } catch (e) { show('second POST', e); }
  console.log(`upstream hits for /flaky-post after two POST calls: ${hits['/v1/flaky-post']}`);
  section('GET 404');
  try { await http.get('/missing'); } catch (e: any) { show('GET /missing', e); console.log(`instanceof HttpResponseError: ${e instanceof HttpResponseError}; body=${JSON.stringify(e.body)}; hits=${hits['/v1/missing']}`); }
  section('GET 404 with throwOnHttpError: false');
  const nf = await http.get('/missing', { throwOnHttpError: false });
  console.log(`status=${nf.status} ok=${nf.ok} data=${JSON.stringify(nf.data)}`);
  section('GET slow (500 ms) with timeout 200ms, default retry');
  try { await http.get('/slow'); } catch (e: any) { show('GET /slow', e); console.log(`instanceof HttpTimeoutError: ${e instanceof HttpTimeoutError}; upstream hits=${hits['/v1/slow']}`); }
  section('toHttpException in a controller');
  const appBase = await app.getUrl();
  await call(appBase, 'GET', '/proxy/missing');
  await call(appBase, 'GET', '/proxy/slow');
  await call(appBase, 'GET', '/proxy/missing-raw');
  await app.close();
  upstream.close();
}
main();
