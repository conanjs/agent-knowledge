import 'reflect-metadata';
import { Controller, Injectable, Module } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { fork } from 'node:child_process';

const t0 = performance.now();
const mode = process.argv[2] ?? 'main';
const log = (s: string) => console.log(`${(performance.now() - t0).toFixed(0).padStart(4)} ms ${s}`);
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));
const counts: Record<string, number> = {};
const DESTROY_DELAY = mode === 'double' ? 300 : 0;

function hooks(name: string) {
  return {
    async onModuleInit() {
      log(`${name}.onModuleInit start`);
      if (mode === 'init-reject' && name === 'OrderRepo') throw new Error('OrderRepo init failed');
      await sleep(20);
      log(`${name}.onModuleInit end`);
    },
    onApplicationBootstrap() { log(`${name}.onApplicationBootstrap`); },
    async onModuleDestroy() {
      counts.destroy = (counts.destroy ?? 0) + 1;
      log(`${name}.onModuleDestroy`);
      if (mode === 'destroy-reject' && name === 'OrderService') throw new Error('OrderService destroy failed');
      if (DESTROY_DELAY) await sleep(DESTROY_DELAY);
    },
    beforeApplicationShutdown(signal?: string) { log(`${name}.beforeApplicationShutdown(${signal})`); },
    onApplicationShutdown(signal?: string) { log(`${name}.onApplicationShutdown(${signal})`); },
  };
}
function withHooks<T extends new (...a: any[]) => any>(name: string, C: T): T {
  Object.assign(C.prototype, hooks(name));
  return C;
}

@Injectable() class DbPool {}
@Injectable() class Clock {}
@Injectable() class OrderRepo { constructor(readonly pool: DbPool) {} }
@Injectable() class OrderService { constructor(readonly repo: OrderRepo, readonly clock: Clock) {} }
@Controller('orders') class OrderController { constructor(readonly svc: OrderService) {} }
@Module({ providers: [DbPool, Clock], exports: [DbPool, Clock] }) class CoreModule {}
@Module({ imports: [CoreModule], providers: [OrderRepo, OrderService], controllers: [OrderController] }) class OrdersModule {}
@Module({ imports: [OrdersModule] }) class AppModule {}
withHooks('DbPool', DbPool); withHooks('Clock', Clock); withHooks('OrderRepo', OrderRepo);
withHooks('OrderService', OrderService); withHooks('OrderController', OrderController);
withHooks('CoreModule(class)', CoreModule); withHooks('OrdersModule(class)', OrdersModule); withHooks('AppModule(class)', AppModule);

function printLevels(app: any) {
  for (const m of app.container.getModules().values()) {
    const items: string[] = [];
    for (const coll of [m.providers, m.controllers]) {
      for (const [, w] of coll) {
        if (['DbPool', 'Clock', 'OrderRepo', 'OrderService', 'OrderController'].includes(w.name)) items.push(`${w.name}=L${w.hierarchyLevel}`);
      }
    }
    console.log(`module ${m.name} distance=${m.distance} ${items.join(' ')}`);
  }
}

async function main() {
  if (mode === 'main') {
    const app = await NestFactory.create(AppModule, { logger: false });
    await app.init();
    printLevels(app);
    log('app.close()');
    await app.close();
    for (const m of ['sigterm', 'sigterm-useProcessExit', 'double', 'init-reject', 'destroy-reject']) {
      console.log(`\n=== child ${m}`);
      await new Promise<void>(resolve => {
        const child = fork(__filename, [m]);
        child.on('exit', (code, signal) => { console.log(`child ${m} exit code=${code} signal=${signal}`); resolve(); });
      });
    }
    return;
  }
  if (mode === 'init-reject') {
    try { const app = await NestFactory.create(AppModule, { logger: false, abortOnError: false }); await app.init(); log('init ok'); await app.close(); }
    catch (e: any) { log(`startup failed: ${e.message}`); }
    return;
  }
  const app = await NestFactory.create(AppModule, { logger: mode === 'destroy-reject' ? ['error'] : false });
  process.on('exit', code => console.log(`exit listener ran, code=${code}`));
  if (mode === 'destroy-reject') { await app.init(); await app.close(); log(`destroy hooks called: ${counts.destroy}`); return; }
  app.enableShutdownHooks([], mode === 'sigterm-useProcessExit' ? { useProcessExit: true } : {});
  await app.listen(0);
  log(`SIGTERM listeners after enableShutdownHooks: ${process.listenerCount('SIGTERM')}`);
  process.kill(process.pid, 'SIGTERM');
  if (mode === 'double') { await sleep(50); log('second SIGTERM'); process.kill(process.pid, 'SIGTERM'); await sleep(2000); log(`destroy hooks called: ${counts.destroy}`); }
}
main();
