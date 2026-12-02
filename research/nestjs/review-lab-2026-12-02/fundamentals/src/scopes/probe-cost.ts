import 'reflect-metadata';
import { Controller, Get, Inject, Injectable, MiddlewareConsumer, Module, NestModule, Scope } from '@nestjs/common';
import { NestFactory, REQUEST } from '@nestjs/core';
import { AsyncLocalStorage } from 'node:async_hooks';
import { fork } from 'node:child_process';

const als = new AsyncLocalStorage<{ user: string }>();

@Injectable() class S3 { v() { return 1; } }
@Injectable() class S2 { constructor(readonly n: S3) {} v() { return this.n.v() + 1; } }
@Injectable() class S1 { constructor(readonly n: S2) {} v() { return this.n.v() + 1; } }
@Controller('single') class SingleController { constructor(readonly s: S1) {} @Get() get() { return { v: this.s.v() }; } }

@Injectable({ scope: Scope.REQUEST }) class R3 { constructor(@Inject(REQUEST) readonly req: any) {} v() { return 1; } }
@Injectable() class R2 { constructor(readonly n: R3) {} v() { return this.n.v() + 1; } }
@Injectable() class R1 { constructor(readonly n: R2) {} v() { return this.n.v() + 1; } }
@Controller('scoped') class ScopedController { constructor(readonly s: R1) {} @Get() get() { return { v: this.s.v() }; } }

@Injectable() class A3 { v() { return als.getStore()!.user.length; } }
@Injectable() class A2 { constructor(readonly n: A3) {} v() { return this.n.v() + 1; } }
@Injectable() class A1 { constructor(readonly n: A2) {} v() { return this.n.v() + 1; } }
@Controller('als') class AlsController { constructor(readonly s: A1) {} @Get() get() { return { v: this.s.v() }; } }

@Module({ controllers: [SingleController, ScopedController, AlsController], providers: [S1, S2, S3, R1, R2, R3, A1, A2, A3] })
class AppModule implements NestModule {
  configure(c: MiddlewareConsumer) {
    c.apply((req: any, res: any, next: () => void) => als.run({ user: 'u1' }, next)).forRoutes('als');
  }
}

async function server() {
  const app = await NestFactory.create(AppModule, { logger: false });
  await app.listen(0, '127.0.0.1');
  process.on('message', (m: any) => { if (m === 'cpu') { const c = process.cpuUsage(); process.send!({ cpu: c.user + c.system }); } });
  process.send!({ url: await app.getUrl() });
}

async function client() {
  const N = Number(process.env.N ?? 4000), CONC = 20, ROUNDS = Number(process.env.ROUNDS ?? 7);
  const child = fork(__filename, ['server']);
  const waitMsg = (key: string) => new Promise<any>(r => { const h = (m: any) => { if (key in m) { child.off('message', h); r(m[key]); } }; child.on('message', h); });
  const url: string = await waitMsg('url');
  const cpu = async () => { const p = waitMsg('cpu'); child.send('cpu'); return p as Promise<number>; };
  const batch = async (path: string, n: number) => {
    let i = 0;
    await Promise.all(Array.from({ length: CONC }, async () => { while (i++ < n) await fetch(`${url}/${path}`).then(r => r.text()); }));
  };
  for (const p of ['single', 'scoped', 'als']) await batch(p, 500); // warm-up
  const res: Record<string, number[]> = { single: [], scoped: [], als: [] };
  for (let r = 0; r < ROUNDS; r++) {
    for (const p of ['single', 'scoped', 'als']) {
      const a = await cpu(); await batch(p, N); const b = await cpu();
      res[p].push((b - a) / N);
    }
  }
  const median = (xs: number[]) => { const s = [...xs].sort((x, y) => x - y); return s[Math.floor(s.length / 2)]; };
  for (const p of ['single', 'scoped', 'als']) console.log(`${p}: median ${median(res[p]).toFixed(1)} us; rounds ${res[p].map(x => x.toFixed(0)).join(', ')}`);
  console.log(`ratio scoped/single ${(median(res.scoped) / median(res.single)).toFixed(2)}; als/single ${(median(res.als) / median(res.single)).toFixed(2)}`);
  child.kill();
}

process.argv[2] === 'server' ? server() : client();
