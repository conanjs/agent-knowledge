import 'reflect-metadata';
import { Injectable, Module, OnModuleInit } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { EventEmitter2, EventEmitterModule, OnEvent } from '@nestjs/event-emitter';
import { CaptureLogger, header, section, sleep, tryCase } from './util';

const seen: string[] = [];
@Injectable()
class Listeners {
  @OnEvent('order.created') plain(p: any) { seen.push(`plain(${p.id})`); }
  @OnEvent('order.created', { priority: 10 }) high(p: any) { seen.push(`priority10(${p.id})`); }
  @OnEvent('order.created', { async: true, priority: 20 }) async deferred(p: any) { seen.push(`async+priority20(${p.id})`); }
  @OnEvent('order.*') wildcard(p: any) { seen.push(`wildcard order.*(${p.id})`); }
  @OnEvent('order.**') deep(p: any) { seen.push(`wildcard order.**(${p.id})`); }
  @OnEvent('order.failed') failsSuppressed() { seen.push('failsSuppressed'); throw new Error('listener failed (suppressErrors default)'); }
  @OnEvent('order.loud', { suppressErrors: false }) failsLoud() { seen.push('failsLoud'); throw new Error('listener failed (suppressErrors: false)'); }
  @OnEvent('order.slow') async slow(p: any) { await sleep(100); seen.push(`slow done(${p.id})`); return 'slow-result'; }
}
@Injectable()
class EarlyEmitter implements OnModuleInit {
  constructor(private readonly events: EventEmitter2) {}
  onModuleInit() { const r = this.events.emit('order.created', { id: 'early' }); console.log(`emit in onModuleInit returned ${r}`); }
}
@Module({ imports: [EventEmitterModule.forRoot({ wildcard: true })], providers: [Listeners, EarlyEmitter] })
class AppModule {}

async function main() {
  header('events', ['@nestjs/event-emitter', 'eventemitter2']);
  const app = await NestFactory.createApplicationContext(AppModule, { logger: new CaptureLogger() });
  await app.init();
  const events = app.get(EventEmitter2);
  section('event emitted in onModuleInit (before listeners are registered)');
  console.log(`seen: ${JSON.stringify(seen)}`);
  section("emit('order.created'): order of sync, priority, async and wildcard listeners");
  seen.length = 0;
  const r = events.emit('order.created', { id: 1 });
  console.log(`emit returned ${r}; seen right after emit: ${JSON.stringify(seen)}`);
  await sleep(50);
  console.log(`seen 50 ms later: ${JSON.stringify(seen)}`);
  section("emit('order.delayed.out_of_stock')");
  seen.length = 0; events.emit('order.delayed.out_of_stock', { id: 2 }); await sleep(10);
  console.log(`seen: ${JSON.stringify(seen)}`);
  section('listener throws, suppressErrors default');
  seen.length = 0;
  await tryCase(async () => { const r2 = events.emit('order.failed', { id: 3 }); console.log(`emit returned ${r2}`); });
  await sleep(10); console.log(`seen: ${JSON.stringify(seen)}`);
  section('emit vs emitAsync with an async listener (100 ms)');
  seen.length = 0;
  events.emit('order.slow', { id: 5 });
  console.log(`after emit: ${JSON.stringify(seen)}`);
  const results = await events.emitAsync('order.slow', { id: 6 });
  console.log(`after await emitAsync: ${JSON.stringify(seen)}; results=${JSON.stringify(results)}`);
  section('listener throws, suppressErrors: false (last case: it may end the process)');
  process.on('uncaughtException', (e) => { console.log(`uncaughtException: ${e.message}`); });
  seen.length = 0;
  await tryCase(async () => { const r3 = events.emit('order.loud', { id: 4 }); console.log(`emit returned ${r3}`); });
  await sleep(10); console.log(`seen: ${JSON.stringify(seen)}`);
  await app.close();
}
main();
