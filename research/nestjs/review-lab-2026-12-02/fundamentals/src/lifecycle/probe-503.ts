import 'reflect-metadata';
import { Controller, Get, Injectable, Module, OnModuleDestroy } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';

const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));
@Injectable() class Slow implements OnModuleDestroy {
  async onModuleDestroy() { console.log('onModuleDestroy start'); await sleep(500); console.log('onModuleDestroy end'); }
}
@Controller('ping') class PingController { @Get() ping() { return { ok: true }; } }
@Module({ providers: [Slow], controllers: [PingController] }) class AppModule {}

async function run(opt: boolean) {
  const app = await NestFactory.create(AppModule, { logger: false, return503OnClosing: opt });
  await app.listen(0, '127.0.0.1');
  const url = await app.getUrl();
  const closing = app.close();
  await sleep(100);
  const r = await fetch(`${url}/ping`, { headers: { connection: 'close' } }).then(async r => `${r.status} ${await r.text()}`).catch(e => `fetch error ${e.cause?.code ?? e.message}`);
  console.log(`return503OnClosing=${opt}: request sent 100 ms into close() (during onModuleDestroy) -> ${r}`);
  await closing;
}
(async () => { await run(false); await run(true); })();
