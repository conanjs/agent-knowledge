import 'reflect-metadata';
import { AsyncLocalStorage } from 'node:async_hooks';
import { IncomingMessage, ServerResponse } from 'node:http';
import { Controller, Get, MiddlewareConsumer, Module, NestModule } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { FastifyAdapter } from '@nestjs/platform-fastify';

// The corrected artifact of request-context-and-async-local-storage.md, verbatim apart from the raw-object check.
export const als = new AsyncLocalStorage<{ requestId: string }>();
const seen: string[] = [];

@Controller() class C {
  @Get() root() { return { id: als.getStore()?.requestId ?? null }; }
  @Get('a/b') nested() { return { id: als.getStore()?.requestId ?? null }; }
}
@Module({ controllers: [C] })
class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer) {
    consumer.apply((req: IncomingMessage, _res: ServerResponse, next: () => void) => {
      seen.push(`req IncomingMessage=${req instanceof IncomingMessage} res ServerResponse=${_res instanceof ServerResponse}`);
      return als.run({ requestId: String(req.headers['x-request-id']) }, () => next());
    }).forRoutes('{*path}');
  }
}
async function main() {
  for (const adapter of ['express', 'fastify']) {
    seen.length = 0;
    const app = adapter === 'express' ? await NestFactory.create(AppModule, { logger: false }) : await NestFactory.create(AppModule, new FastifyAdapter(), { logger: false });
    await app.listen(0);
    const base = (await app.getUrl()).replace('[::1]', '127.0.0.1');
    const root = await (await fetch(`${base}/`, { headers: { 'x-request-id': 'r' } })).text();
    const nested = await (await fetch(`${base}/a/b`, { headers: { 'x-request-id': 'n' } })).text();
    console.log(`${adapter} corrected artifact forRoutes('{*path}'): GET / -> ${root}; GET /a/b -> ${nested}; middleware saw: ${[...new Set(seen)].join(' | ')}`);
    await app.close();
  }
}
main().catch((e) => { console.error(e); process.exit(1); });
