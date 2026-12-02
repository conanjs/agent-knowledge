import 'reflect-metadata';
import { AsyncLocalStorage } from 'node:async_hooks';
import { fork } from 'node:child_process';
import { Controller, Get, Inject, Injectable, MiddlewareConsumer, Module, NestModule, Scope } from '@nestjs/common';
import { NestFactory, REQUEST } from '@nestjs/core';

const als = new AsyncLocalStorage<{ requestId: string }>();

@Injectable() class S3 { value() { return 3; } }
@Injectable() class S2 { constructor(private s: S3) {} value() { return this.s.value() + 2; } }
@Injectable() class S1 { constructor(private s: S2) {} value() { return this.s.value() + 1; } }
@Controller('single') class SingleC { constructor(private s: S1) {} @Get() get() { return { v: this.s.value() }; } }

@Injectable({ scope: Scope.REQUEST }) class R3 { constructor(@Inject(REQUEST) private req: any) {} value() { return String(this.req.headers['x-request-id']).length; } }
@Injectable() class R2 { constructor(private s: R3) {} value() { return this.s.value() + 2; } }
@Injectable() class R1 { constructor(private s: R2) {} value() { return this.s.value() + 1; } }
@Controller('scoped') class ScopedC { constructor(private s: R1) {} @Get() get() { return { v: this.s.value() }; } }

@Injectable() class A3 { value() { return String(als.getStore()?.requestId).length; } }
@Injectable() class A2 { constructor(private s: A3) {} value() { return this.s.value() + 2; } }
@Injectable() class A1 { constructor(private s: A2) {} value() { return this.s.value() + 1; } }
@Controller('als') class AlsC { constructor(private s: A1) {} @Get() get() { return { v: this.s.value() }; } }

@Module({ controllers: [SingleC, ScopedC, AlsC], providers: [S1, S2, S3, R1, R2, R3, A1, A2, A3] })
class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer) {
    consumer.apply((req: any, _res: any, next: () => void) => als.run({ requestId: String(req.headers['x-request-id']) }, () => next())).forRoutes('als');
  }
}

async function server() {
  const app = await NestFactory.create(AppModule, { logger: false });
  await app.listen(0, '127.0.0.1');
  process.on('message', (m: any) => { if (m === 'cpu') { const u = process.cpuUsage(); process.send!({ cpu: u.user + u.system }); } });
  process.send!({ url: await app.getUrl() });
}

async function client() {
  const child = fork(__filename, ['server']);
  const url: string = await new Promise((r) => child.once('message', (m: any) => r(m.url)));
  const cpu = () => new Promise<number>((r) => { child.once('message', (m: any) => r(m.cpu)); child.send('cpu'); });
  const batch = async (path: string, n: number, conc: number) => {
    let next = 0;
    await Promise.all(Array.from({ length: conc }, async () => { while (next < n) { next++; await (await fetch(`${url}/${path}`, { headers: { 'x-request-id': 'abc' } })).text(); } }));
  };
  for (const p of ['single', 'scoped', 'als']) await batch(p, 2000, 20); // warm-up
  const res: Record<string, number[]> = { single: [], scoped: [], als: [] };
  for (let round = 0; round < 7; round++) {
    for (const p of ['single', 'scoped', 'als']) {
      const before = await cpu(); await batch(p, 4000, 20); const after = await cpu();
      res[p].push((after - before) / 4000);
    }
  }
  const median = (a: number[]) => [...a].sort((x, y) => x - y)[3];
  for (const p of Object.keys(res)) console.log(`${p}: median ${median(res[p]).toFixed(1)} us; rounds ${res[p].map((x) => x.toFixed(0)).join(', ')}`);
  console.log(`ratio scoped/single ${(median(res.scoped) / median(res.single)).toFixed(2)}, als/single ${(median(res.als) / median(res.single)).toFixed(2)}`);
  child.kill();
}
if (process.argv[2] === 'server') server(); else client();
