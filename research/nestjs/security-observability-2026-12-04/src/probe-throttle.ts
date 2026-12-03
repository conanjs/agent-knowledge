import 'reflect-metadata';
import { Controller, Get, Module } from '@nestjs/common';
import { APP_GUARD, NestFactory } from '@nestjs/core';
import { SkipThrottle, Throttle, ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { versions } from './common.js';

@Controller()
class C {
  @Get('limited') limited() { return 'ok'; }
  @Get('free') @SkipThrottle() free() { return 'ok'; }
  @Get('strict') @Throttle({ default: { limit: 1, ttl: 2000 } }) strict() { return 'ok'; }
}
@Module({
  imports: [ThrottlerModule.forRoot({ throttlers: [{ ttl: 2000, limit: 3 }] })],
  controllers: [C],
  providers: [{ provide: APP_GUARD, useClass: ThrottlerGuard }],
})
class AppModule {}

async function main() {
  versions('@nestjs/core', '@nestjs/throttler');
  const app = await NestFactory.create(AppModule, { logger: false });
  await app.listen(0);
  const base = await app.getUrl();
  for (const path of ['/limited', '/free', '/strict']) {
    const out: string[] = [];
    for (let i = 1; i <= 5; i++) {
      const r = await fetch(base + path);
      const h = ['x-ratelimit-limit', 'x-ratelimit-remaining', 'retry-after'].map((n) => r.headers.get(n) ?? '-').join('/');
      out.push(`${i}:${r.status}(${h})${r.status === 429 ? ' ' + (await r.text()) : ''}`);
    }
    console.log(`GET ${path} x5 (limit/remaining/retry-after): ${out.join(' ')}`);
  }
  await new Promise((r) => setTimeout(r, 2100));
  console.log(`GET /limited after 2.1 s: ${(await fetch(base + '/limited')).status}`);
  await app.close();
}
main();
