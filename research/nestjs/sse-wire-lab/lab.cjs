// Raw-socket view of a NestJS @Sse() response (Fastify adapter).
require('reflect-metadata');
const net = require('net');
const { Controller, Sse, Module, HttpException } = require('@nestjs/common');
const { NestFactory } = require('@nestjs/core');
const { FastifyAdapter } = require('@nestjs/platform-fastify');
const { Observable } = require('rxjs');

const t0 = { v: 0 };
const ms = () => (Number(process.hrtime.bigint() - t0.v) / 1e6).toFixed(2);
const log = (...a) => console.log(`[${ms()} ms]`, ...a);

class C {
  async immediate() {
    await new Promise((r) => setTimeout(r, 50)); // like waiting for the upstream "connected"
    log('server: handler resolves');
    return new Observable((s) => {
      log('server: Nest subscribed; sending connected');
      s.next({ type: 'connected', retry: 1000, data: { ok: true } });
      log('server: next(connected) returned');
      const a = setTimeout(() => { log('server: next(payment)'); s.next({ type: 'payment', data: { blNos: ['B1'] } }); }, 200);
      const b = setTimeout(() => { log('server: complete'); s.complete(); }, 400);
      return () => { clearTimeout(a); clearTimeout(b); };
    });
  }
  async silent() {
    log('server: handler resolves (Observable emits nothing for 300 ms)');
    return new Observable((s) => {
      log('server: Nest subscribed; nothing sent');
      const a = setTimeout(() => { log('server: next(ping) at 300 ms'); s.next({ type: 'ping', data: '' }); s.complete(); }, 300);
      return () => clearTimeout(a);
    });
  }
  async refuse() {
    await new Promise((r) => setTimeout(r, 50));
    log('server: handler rejects with 429');
    throw new HttpException({ status: 429, code: 'ERR-429', message: 'Too many open streams' }, 429);
  }
}
const d = (k) => Object.getOwnPropertyDescriptor(C.prototype, k);
for (const k of ['immediate', 'silent', 'refuse']) Object.defineProperty(C.prototype, k, Sse(k)(C.prototype, k, d(k)) || d(k));
Controller('lab')(C);
class M {}
Module({ controllers: [C] })(M);

function rawGet(port, path) {
  return new Promise((resolve) => {
    const sock = net.connect(port, '127.0.0.1', () => {
      t0.v = process.hrtime.bigint();
      log(`client: GET ${path} sent`);
      sock.write(`GET /lab/${path} HTTP/1.1\r\nHost: localhost\r\nAccept: text/event-stream\r\n\r\n`);
    });
    let n = 0;
    sock.on('data', (buf) => { n++; log(`client: TCP read #${n} (${buf.length} bytes):`, JSON.stringify(buf.toString())); });
    sock.on('end', () => { log('client: server closed the connection'); resolve(); });
    setTimeout(() => { sock.destroy(); resolve(); }, 1000);
  });
}

(async () => {
  const app = await NestFactory.create(M, new FastifyAdapter(), { logger: false });
  await app.listen(0, '127.0.0.1');
  const port = app.getHttpServer().address().port;
  for (const p of ['immediate', 'silent', 'refuse']) { console.log(`\n===== /lab/${p}`); await rawGet(port, p); }
  await app.close();
})();
