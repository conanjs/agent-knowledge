import 'reflect-metadata';
import { Controller, Get, Injectable, Module } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { HealthCheck, HealthCheckService, HealthIndicatorService, TerminusModule, TypeOrmHealthIndicator } from '@nestjs/terminus';
import { TypeOrmModule } from '@nestjs/typeorm';
import { call, PG, versions } from './common.js';

@Injectable() class LabIndicators {
  constructor(private h: HealthIndicatorService) {}
  up(key: string) { return this.h.check(key).up({ note: 'fine' }); }
  down(key: string) { return this.h.check(key).down('queue stalled'); }
  degraded(key: string) { return this.h.check(key).degraded('cache unreachable'); }
  slow(key: string) { return this.h.check(key).attempt(({ signal }: any) => new Promise((r, j) => { const t = setTimeout(r, 1000); signal.addEventListener('abort', () => { clearTimeout(t); j(new Error('aborted')); }); })).withTimeout('100ms'); }
  attemptThrows(key: string) { return this.h.check(key).attempt(() => { throw new Error('ping failed'); }); }
  buggy(_key: string): any { throw new Error('bug in indicator'); }
}
@Controller('health')
class HealthController {
  constructor(private health: HealthCheckService, private db: TypeOrmHealthIndicator, private lab: LabIndicators) {}
  @Get('live') @HealthCheck() live() { return this.health.check([]); }
  @Get('ready') @HealthCheck() ready() { return this.health.check([() => this.db.pingCheck('database'), () => this.lab.up('queue')]); }
  @Get('degraded') @HealthCheck() deg() { return this.health.check([() => this.db.pingCheck('database'), () => this.lab.degraded('cache')]); }
  @Get('down') @HealthCheck() down() { return this.health.check([() => this.lab.degraded('cache'), () => this.lab.down('queue')]); }
  @Get('timeout') @HealthCheck() timeout() { return this.health.check([() => this.lab.slow('slow')]); }
  @Get('attempt') @HealthCheck() attempt() { return this.health.check([() => this.lab.attemptThrows('ping')]); }
  @Get('buggy') @HealthCheck() buggy() { return this.health.check([() => this.lab.buggy('x')]); }
}
@Module({
  imports: [TerminusModule.forRoot({ logger: false }), TypeOrmModule.forRoot({ type: 'postgres', url: PG('lab') })],
  controllers: [HealthController],
  providers: [LabIndicators],
})
class AppModule {}

async function main() {
  versions('@nestjs/core', '@nestjs/terminus', '@nestjs/typeorm', 'typeorm');
  const app = await NestFactory.create(AppModule, { logger: false });
  await app.listen(0);
  const base = await app.getUrl();
  for (const p of ['live', 'ready', 'degraded', 'down', 'timeout', 'attempt', 'buggy']) await call(base, 'GET', `/health/${p}`);
  await app.close();
}
main();
