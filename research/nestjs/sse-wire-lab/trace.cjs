// Trace every write on the HTTP response and its socket for one NestJS @Sse() request.
// The client runs in a separate process (client.cjs), so its reads show what really arrived.
require('reflect-metadata');
const http = require('http');
const net = require('net');
const { spawnSync, spawn } = require('child_process');
const { Controller, Sse, Module } = require('@nestjs/common');
const { NestFactory } = require('@nestjs/core');
const { FastifyAdapter } = require('@nestjs/platform-fastify');
const { Observable } = require('rxjs');

let t0 = process.hrtime.bigint();
const ms = () => (Number(process.hrtime.bigint() - t0) / 1e6).toFixed(3);
const out = [];
const log = (s) => out.push(`[${ms()} ms] ${s}`);
let tracing = false;
const show = (v) => JSON.stringify(String(v)).slice(0, 70);

// Wrap the methods involved in sending bytes.
const wrap = (proto, name, fmt) => {
  const orig = proto[name];
  proto[name] = function (...a) {
    if (tracing && (this instanceof http.ServerResponse || this._httpMessage)) log(fmt(this, a));
    return orig.apply(this, a);
  };
};
wrap(http.ServerResponse.prototype, 'writeHead', (r, a) => `res.writeHead(${a[0]})`);
wrap(http.ServerResponse.prototype, 'flushHeaders', () => 'res.flushHeaders()');
wrap(http.ServerResponse.prototype, 'write', (r, a) => `res.write(${show(a[0])})  socket corked=${r.socket.writableCorked}`);
wrap(http.ServerResponse.prototype, 'cork', () => 'res.cork()');
wrap(http.ServerResponse.prototype, 'uncork', () => 'res.uncork()  <- connectionCorkNT on process.nextTick');
// What reaches libuv: one call per system write.
const SW = net.Socket.prototype;
const origWG = SW._writeGeneric;
SW._writeGeneric = function (writev, data, enc, cb) {
  if (tracing && this._httpMessage) {
    const parts = writev ? data.map((d) => d.chunk) : [data];
    log(`socket ${writev ? 'writev' : 'write'} -> kernel: ${parts.length} piece(s), ${parts.reduce((n, p) => n + Buffer.byteLength(p), 0)} bytes: ${parts.map(show).join(' + ')}`);
  }
  return origWG.call(this, writev, data, enc, cb);
};

class C {
  async events() {
    await new Promise((r) => setTimeout(r, 30));
    return new Observable((s) => {
      log('Observable subscribed by Nest; next(connected)');
      s.next({ type: 'connected', retry: 1000, data: { ok: true } });
      log('next(connected) returned (still in the same synchronous call)');
      process.nextTick(() => log('a nextTick queued right after next(connected) runs'));
      Promise.resolve().then(() => log('a Promise.then queued right after next(connected) runs'));
      const a = setTimeout(() => { log('timer: next(payment)'); s.next({ type: 'payment', data: { n: 1 } }); }, 100);
      const b = setTimeout(() => { log('timer: complete'); s.complete(); }, 200);
      return () => { clearTimeout(a); clearTimeout(b); };
    });
  }
}
const d = Object.getOwnPropertyDescriptor(C.prototype, 'events');
Object.defineProperty(C.prototype, 'events', Sse('events')(C.prototype, 'events', d) || d);
Controller('lab')(C);
class M {}
Module({ controllers: [C] })(M);

(async () => {
  const app = await NestFactory.create(M, new FastifyAdapter(), { logger: false });
  await app.listen(0, '127.0.0.1');
  const port = app.getHttpServer().address().port;
  tracing = true; t0 = process.hrtime.bigint();
  const child = spawn(process.execPath, [__dirname + '/client.cjs', String(port)], { stdio: ['ignore', 'pipe', 'inherit'] });
  let clientOut = '';
  child.stdout.on('data', (b) => (clientOut += b));
  child.on('exit', async () => {
    tracing = false;
    console.log('--- server side (this process)');
    console.log(out.join('\n'));
    console.log('--- client side (separate process; times are its own)');
    console.log(clientOut.trim());
    await app.close();
  });
})();
