import 'reflect-metadata';
import { Controller, Get, Injectable, Module, Param, Post } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';

const waits: Record<string, () => Promise<unknown>> = {
  'Promise.resolve()': () => Promise.resolve(),
  'async fn with no I/O': async () => 42,
  'setImmediate': () => new Promise((r) => setImmediate(r)),
  'setTimeout 0': () => new Promise((r) => setTimeout(r, 0)),
  'setTimeout 1': () => new Promise((r) => setTimeout(r, 1)),
};
@Injectable() class Counter { count = 0; }
@Controller()
class C {
  constructor(private readonly c: Counter) {}
  @Post('reset') reset() { this.c.count = 0; return {}; }
  @Get('count') get() { return { count: this.c.count }; }
  @Post('inc/:kind') async inc(@Param('kind') kind: string) {
    const current = this.c.count;
    await waits[decodeURIComponent(kind)]();
    this.c.count = current + 1;
    return {};
  }
}
@Module({ controllers: [C], providers: [Counter] }) class AppModule {}
async function main() {
  const app = await NestFactory.create(AppModule, { logger: false });
  await app.listen(0);
  const base = (await app.getUrl()).replace('[::1]', '127.0.0.1');
  for (const kind of Object.keys(waits)) {
    const seen: number[] = [];
    for (let run = 0; run < 3; run++) {
      await fetch(`${base}/reset`, { method: 'POST' });
      await Promise.all(Array.from({ length: 100 }, () => fetch(`${base}/inc/${encodeURIComponent(kind)}`, { method: 'POST' }).then((r) => r.text())));
      seen.push(((await (await fetch(`${base}/count`)).json()) as any).count);
    }
    console.log(`read, await ${kind}, write; 100 concurrent POSTs, 3 runs: ${seen.join(', ')}`);
  }
  await app.close();
}
main();
