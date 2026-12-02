import 'reflect-metadata';
import { Controller, Get, Module } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { fork } from 'node:child_process';

@Controller()
class BlockController {
  @Get('cpu') cpu() {
    const end = Date.now() + 300;
    while (Date.now() < end) { /* busy */ }
    return { done: true };
  }
  @Get('fast') fast() { return { ok: true }; }
}
@Module({ controllers: [BlockController] }) class AppModule {}

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
const median = (a: number[]) => { const s = [...a].sort((x, y) => x - y); return s[Math.floor(s.length / 2)]; };

async function server() {
  const app = await NestFactory.create(AppModule, { logger: false });
  await app.listen(0, '127.0.0.1');
  process.send!({ url: await app.getUrl() });
}

async function client() {
  const child = fork(__filename, ['server']);
  const url: string = await new Promise((r) => child.once('message', (m: any) => r(m.url)));
  for (let i = 0; i < 20; i++) await (await fetch(`${url}/fast`)).text(); // warm-up
  const alone: number[] = [];
  for (let i = 0; i < 5; i++) { const t = performance.now(); await (await fetch(`${url}/fast`)).text(); alone.push(performance.now() - t); }
  const blocked: number[] = [];
  for (let i = 0; i < 5; i++) {
    const cpu = fetch(`${url}/cpu`).then((r) => r.text());
    await sleep(30);
    const t = performance.now(); await (await fetch(`${url}/fast`)).text(); blocked.push(performance.now() - t);
    await cpu; await sleep(50);
  }
  console.log('GET /fast alone (ms):', alone.map((x) => x.toFixed(1)).join(', '), 'median', median(alone).toFixed(1));
  console.log('GET /fast 30 ms after GET /cpu (ms):', blocked.map((x) => x.toFixed(1)).join(', '), 'median', median(blocked).toFixed(1));
  child.kill();
}

if (process.argv[2] === 'server') server(); else client();
