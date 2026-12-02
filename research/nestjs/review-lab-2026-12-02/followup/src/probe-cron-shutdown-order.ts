// When do @Cron and @Interval jobs stop, relative to the other shutdown hooks? (finding F9, nest-sync review)
// One application with a @Cron job every second, an @Interval job every 250 ms, and a provider whose
// onModuleDestroy() takes 2.5 s. app.close() is called after about 1.5 s; every tick is labelled with the
// shutdown phase it fired in, and every phase logs whether the HTTP server was still listening.
import 'reflect-metadata';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { BeforeApplicationShutdown, Controller, Get, Injectable, Module, OnApplicationShutdown, OnModuleDestroy } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { Cron, Interval, ScheduleModule } from '@nestjs/schedule';

const t0 = Date.now();
const ms = () => String(Date.now() - t0).padStart(5);
let phase = 'running';
const lines: string[] = [];
const log = (s: string) => lines.push(`${ms()} ms  [${phase}] ${s}`);
let server: { listening: boolean } | undefined;

@Injectable()
class Jobs {
  @Cron('* * * * * *', { name: 'every-second' }) cron() { log('cron tick'); }
  @Interval('every-250ms', 250) interval() { log('interval tick'); }
}

@Injectable()
class SlowResource implements OnModuleDestroy, BeforeApplicationShutdown, OnApplicationShutdown {
  async onModuleDestroy() {
    phase = 'onModuleDestroy';
    log(`onModuleDestroy start; HTTP server listening=${server?.listening}`);
    await new Promise((r) => setTimeout(r, 2500));
    log('onModuleDestroy end');
  }
  beforeApplicationShutdown() { phase = 'beforeApplicationShutdown'; log(`beforeApplicationShutdown; HTTP server listening=${server?.listening}`); }
  onApplicationShutdown() { phase = 'onApplicationShutdown'; log(`onApplicationShutdown; HTTP server listening=${server?.listening}`); }
}

@Controller() class Ping { @Get() ping() { return 'ok'; } }

@Module({ imports: [ScheduleModule.forRoot()], controllers: [Ping], providers: [Jobs, SlowResource] })
class AppModule {}

async function main() {
  const v = (p: string) => JSON.parse(readFileSync(join('node_modules', p, 'package.json'), 'utf8')).version;
  console.log(`node ${process.version} ${process.platform}-${process.arch} core ${v('@nestjs/core')} schedule ${v('@nestjs/schedule')} cron ${v('cron')}`);
  const app = await NestFactory.create(AppModule, { logger: ['error', 'warn'] });
  await app.listen(0, '127.0.0.1');
  server = app.getHttpServer();
  await new Promise((r) => setTimeout(r, 1500));
  phase = 'close() called';
  log('app.close() called');
  await app.close();
  phase = 'after close()';
  log('app.close() resolved');
  await new Promise((r) => setTimeout(r, 1200));
  log('1.2 s after close(): no tick expected above this line');
  for (const l of lines) console.log(l);
  const during = lines.filter((l) => l.includes('[onModuleDestroy]') && l.endsWith('tick')).length;
  const after = lines.filter((l) => /\[(beforeApplicationShutdown|onApplicationShutdown|after close\(\))\]/.test(l) && l.endsWith('tick')).length;
  console.log(`ticks while onModuleDestroy() ran: ${during}; ticks after beforeApplicationShutdown(): ${after}`);
}
main().catch((e) => { console.error(e); process.exit(1); });
