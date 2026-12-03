import 'reflect-metadata';
import { Controller, Get, Module } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { CircuitBreaker, Fallback, ResilienceEvents, ResilienceModule, Retry, Signal, Timeout } from '@nestjs/resilience';
import { call, versions } from './common.js';

const sleep = (ms: number, signal?: AbortSignal) => new Promise<void>((res, rej) => {
  const t = setTimeout(res, ms);
  signal?.addEventListener('abort', () => { clearTimeout(t); rej(signal.reason); });
});
let flakyCalls = 0, downCalls = 0, slowAborted = 0;

@Controller()
class C {
  @Get('slow') @Timeout('100ms') async slow(@Signal() signal: AbortSignal) {
    try { await sleep(500, signal); } catch (e) { slowAborted++; throw e; }
    return 'late';
  }
  @Get('flaky') @Retry({ attempts: 3, backoff: { delay: '10ms' } }) flaky() {
    flakyCalls++;
    if (flakyCalls % 3 !== 0) throw new Error('flaky failure');
    return { flakyCalls };
  }
  @Get('down') @CircuitBreaker({ name: 'down', minimumCalls: 4, failureRateThreshold: 50, openDuration: '1s' }) down() {
    downCalls++;
    throw new Error('dependency down');
  }
  @Get('fallback') @Fallback('flat') @Timeout('50ms') async withFallback(@Signal() signal: AbortSignal) { await sleep(500, signal); return 'late'; }
  flat() { return { service: 'flat-rate' }; }
}
@Module({ imports: [ResilienceModule.forRoot({})], controllers: [C] }) class AppModule {}

async function main() {
  versions('@nestjs/core', '@nestjs/resilience');
  const app = await NestFactory.create(AppModule, { logger: false });
  const events: string[] = [];
  app.get(ResilienceEvents).events$.subscribe((e: any) => events.push(`${e.type}${e.to ? '->' + e.to : ''}`));
  await app.listen(0);
  const base = await app.getUrl();
  await call(base, 'GET', '/slow', {}, '@Timeout(100ms), handler waits 500 ms');
  await new Promise((r) => setTimeout(r, 50));
  console.log(`slow handler saw its signal abort: ${slowAborted}`);
  await call(base, 'GET', '/flaky', {}, '@Retry(3 attempts), fails twice');
  console.log(`flaky handler runs: ${flakyCalls}`);
  for (let i = 1; i <= 6; i++) {
    const r = await call(base, 'GET', '/down', {}, `breaker call ${i}`);
    if (r.status === 503) console.log(`  Retry-After: ${r.headers.get('retry-after')}`);
  }
  console.log(`down handler runs: ${downCalls}`);
  await new Promise((r) => setTimeout(r, 1100));
  await call(base, 'GET', '/down', {}, 'after openDuration (half-open probe)');
  console.log(`down handler runs: ${downCalls}`);
  await call(base, 'GET', '/fallback', {}, '@Fallback after a timeout');
  console.log(`events: ${events.join(', ')}`);
  await app.close();
}
main();
