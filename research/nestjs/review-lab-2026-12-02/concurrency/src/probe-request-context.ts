import 'reflect-metadata';
import { AsyncLocalStorage } from 'node:async_hooks';
import { EventEmitter } from 'node:events';
import { ArgumentsHost, CallHandler, CanActivate, Catch, Controller, ExceptionFilter, ExecutionContext, Get, Injectable, MiddlewareConsumer, Module, NestInterceptor, NestModule, PipeTransform, Query, UseFilters, UseGuards, UseInterceptors } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { FastifyAdapter } from '@nestjs/platform-fastify';
import { tap } from 'rxjs';

export const als = new AsyncLocalStorage<{ requestId: string }>();
const log: string[] = [];
const record = (stage: string) => log.push(`${stage}=${als.getStore()?.requestId}`);
const emitter = new EventEmitter();
emitter.on('evt', () => record('emitter-listener')); // registered at load time, outside any request
const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

@Injectable() class RecGuard implements CanActivate { canActivate() { record('guard'); return true; } }
@Injectable() class RecInterceptor implements NestInterceptor {
  intercept(_c: ExecutionContext, next: CallHandler) { record('interceptor-before'); return next.handle().pipe(tap(() => record('interceptor-tap'))); }
}
@Injectable() class RecPipe implements PipeTransform { transform(v: unknown) { record('pipe'); return v; } }
@Catch() class RecFilter implements ExceptionFilter {
  catch(_e: unknown, host: ArgumentsHost) {
    record('filter');
    const res: any = host.switchToHttp().getResponse();
    if (typeof res.status === 'function' && typeof res.json === 'function') res.status(500).json({ caught: true });
    else res.code(500).send({ caught: true });
  }
}
@Injectable() class Svc {
  async work() {
    await sleep(1);
    record('service-after-await');
    await new Promise<void>((r) => setTimeout(() => { record('setTimeout'); r(); }, 5));
    emitter.emit('evt');
  }
}
@Controller()
@UseGuards(RecGuard) @UseInterceptors(RecInterceptor) @UseFilters(RecFilter)
class CtxController {
  constructor(private readonly svc: Svc) {}
  @Get() root() { record('root-handler'); return { ok: true }; }
  @Get('ctx') async ctx(@Query('q', RecPipe) _q: string) { record('handler'); await this.svc.work(); return { ok: true }; }
  @Get('boom') boom() { record('handler-boom'); throw new Error('boom'); }
}
@Module({ controllers: [CtxController], providers: [Svc] })
class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer) {
    consumer.apply((req: any, _res: any, next: () => void) => als.run({ requestId: String(req.headers['x-request-id']) }, () => next()))
      .forRoutes('*path');
  }
}

async function runOn(name: string, factory: () => Promise<any>) {
  const app = await factory();
  await app.listen(0);
  const base = (await app.getUrl()).replace('[::1]', '127.0.0.1');
  log.length = 0;
  const r1 = await fetch(`${base}/ctx?q=1`, { headers: { 'x-request-id': 'req-1' } });
  console.log(`${name} GET /ctx (req-1) ${r1.status}:`, log.join(' '));
  log.length = 0;
  const r2 = await fetch(`${base}/boom`, { headers: { 'x-request-id': 'req-2' } });
  console.log(`${name} GET /boom (req-2) ${r2.status} ${await r2.text()}:`, log.join(' '));
  log.length = 0;
  const r3 = await fetch(`${base}/`, { headers: { 'x-request-id': 'req-3' } });
  console.log(`${name} GET / (req-3, root path, middleware forRoutes('*path')) ${r3.status}:`, log.join(' '));
  await app.close();
}

async function main() {
  await runOn('express', () => NestFactory.create(AppModule, { logger: false }));
  await runOn('fastify', () => NestFactory.create(AppModule, new FastifyAdapter(), { logger: false }));
}
main().catch((e) => { console.error(e); process.exit(1); });
