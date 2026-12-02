import 'reflect-metadata';
import { AsyncLocalStorage } from 'node:async_hooks';
import { Controller, Get, MiddlewareConsumer, Module, NestModule } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { FastifyAdapter } from '@nestjs/platform-fastify';

const als = new AsyncLocalStorage<{ requestId: string }>();
const warnings: string[] = [];

@Controller() class C {
  @Get() root() { return { id: als.getStore()?.requestId ?? null }; }
  @Get('a/b') nested() { return { id: als.getStore()?.requestId ?? null }; }
}
function moduleFor(pattern: string) {
  @Module({ controllers: [C] })
  class M implements NestModule {
    configure(consumer: MiddlewareConsumer) {
      consumer.apply((req: any, _res: any, next: () => void) => als.run({ requestId: String(req.headers['x-request-id']) }, () => next())).forRoutes(pattern);
    }
  }
  return M;
}
async function main() {
  for (const adapter of ['express', 'fastify']) {
    for (const pattern of ['*path', '{*path}', '*', '/']) {
      const logger = { log() {}, error(m: any) { warnings.push(String(m)); }, warn(m: any) { warnings.push(String(m)); }, debug() {}, verbose() {} };
      warnings.length = 0;
      const app = adapter === 'express' ? await NestFactory.create(moduleFor(pattern), { logger }) : await NestFactory.create(moduleFor(pattern), new FastifyAdapter(), { logger });
      await app.listen(0);
      const base = (await app.getUrl()).replace('[::1]', '127.0.0.1');
      const root = await (await fetch(`${base}/`, { headers: { 'x-request-id': 'r' } })).text();
      const nested = await (await fetch(`${base}/a/b`, { headers: { 'x-request-id': 'n' } })).text();
      console.log(`${adapter} forRoutes('${pattern}'): GET / -> ${root}; GET /a/b -> ${nested}${warnings.length ? ' ; warnings: ' + warnings.join(' | ').slice(0, 200) : ''}`);
      await app.close();
    }
  }
}
main().catch((e) => { console.error(e); process.exit(1); });
