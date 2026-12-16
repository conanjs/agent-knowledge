// E7: NestJS 12.6.3 @Sse() on Express, plain CommonJS (decorators applied by hand, no TypeScript).
// Prints the response headers, the raw events, what an Observable error sends, and whether a client
// disconnect unsubscribes the handler's Observable.
require('reflect-metadata');
const { Controller, Sse, Module } = require('@nestjs/common');
const { NestFactory } = require('@nestjs/core');
const { interval, map, take, throwError, concat, of, finalize } = require('rxjs');
const http = require('node:http');

let unsubscribed = false;
class EventsController {
  ticks() { return interval(200).pipe(take(3), map((n) => ({ data: { n } }))); }
  withId() { return of({ data: 'a', id: 'custom-7', type: 'note' }, { data: 'b' }); }
  failing() { return concat(of({ data: 'ok' }), throwError(() => new Error('boom'))); }
  endless() { return interval(100).pipe(map((n) => ({ data: n })), finalize(() => { unsubscribed = true; })); }
}
const P = EventsController.prototype;
for (const [name, path] of [['ticks', 'ticks'], ['withId', 'with-id'], ['failing', 'failing'], ['endless', 'endless']]) {
  Sse(path)(P, name, Object.getOwnPropertyDescriptor(P, name));
}
Controller('events')(EventsController);
class AppModule {}
Module({ controllers: [EventsController] })(AppModule);

const get = (port, path, abortAfterMs) => new Promise((resolve) => {
  const req = http.get({ port, path, headers: { Accept: 'text/event-stream' } }, (res) => {
    let body = '';
    res.on('data', (c) => (body += c));
    res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, body }));
    if (abortAfterMs) setTimeout(() => { req.destroy(); resolve({ status: res.statusCode, aborted: true, body }); }, abortAfterMs);
  });
});

(async () => {
  const app = await NestFactory.create(AppModule, { logger: false });
  await app.listen(0, '127.0.0.1');
  const { port } = app.getHttpServer().address();
  const ticks = await get(port, '/events/ticks');
  const pick = ({ 'content-type': ct, 'cache-control': cc, connection, 'x-accel-buffering': xab, 'transfer-encoding': te }) => ({ 'content-type': ct, 'cache-control': cc, connection, 'x-accel-buffering': xab, 'transfer-encoding': te });
  console.log('nestjs/core', require('@nestjs/core/package.json').version, 'node', process.version);
  console.log('ticks headers', JSON.stringify(pick(ticks.headers)));
  console.log('ticks body', JSON.stringify(ticks.body));
  console.log('with-id body', JSON.stringify((await get(port, '/events/with-id')).body));
  console.log('failing body', JSON.stringify((await get(port, '/events/failing')).body));
  await get(port, '/events/endless', 350);
  await new Promise((r) => setTimeout(r, 300));
  console.log('endless: Observable unsubscribed after client disconnect =', unsubscribed);
  await app.close();
})();
