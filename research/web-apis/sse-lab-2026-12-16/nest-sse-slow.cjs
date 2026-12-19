// E7b: NestJS 12.6.3 @Sse({ maxPendingDataLength }) against a client that stops reading.
require('reflect-metadata');
const { Controller, Sse, Module } = require('@nestjs/common');
const { NestFactory } = require('@nestjs/core');
const { interval, map, finalize } = require('rxjs');
const http = require('node:http');
let emitted = 0, unsubscribedAt = null;
const t0 = Date.now();
class C { flood() { return interval(1).pipe(map(() => { emitted++; return { data: 'x'.repeat(1024) }; }), finalize(() => { unsubscribedAt = Date.now() - t0; })); } }
Sse('flood', { maxPendingDataLength: 256 * 1024 })(C.prototype, 'flood', Object.getOwnPropertyDescriptor(C.prototype, 'flood'));
Controller('events')(C);
class M {} Module({ controllers: [C] })(M);
(async () => {
  const app = await NestFactory.create(M, { logger: ['warn', 'error'] });
  await app.listen(0, '127.0.0.1');
  const { port } = app.getHttpServer().address();
  let received = 0, closedAt = null;
  http.get({ port, path: '/events/flood', headers: { Accept: 'text/event-stream' } }, (res) => {
    res.once('data', (c) => { received += c.length; res.pause(); }); // read one chunk, then stop reading
    res.on('close', () => { closedAt = Date.now() - t0; });
  }).on('error', (e) => { closedAt = closedAt ?? Date.now() - t0; console.log('client socket:', e.code || e.message); });
  await new Promise((r) => setTimeout(r, 15000));
  console.log(JSON.stringify({ nestjsCore: require('@nestjs/core/package.json').version, maxPendingDataLength: 262144, emitted, clientBytesRead: received, observableUnsubscribedAtMs: unsubscribedAt, clientCloseAtMs: closedAt }));
  await app.close();
})();
