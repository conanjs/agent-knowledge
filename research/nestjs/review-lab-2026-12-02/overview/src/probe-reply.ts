// NB-9 practice: does a global filter that answers through HttpAdapterHost.httpAdapter.reply() work for a middleware error on Fastify and Express?
import 'reflect-metadata';
import {
  ArgumentsHost, Catch, Controller, ExceptionFilter, ForbiddenException, Get, HttpException, Injectable, MiddlewareConsumer,
  Module, NestMiddleware, NestModule,
} from '@nestjs/common';
import { HttpAdapterHost, NestFactory } from '@nestjs/core';
import { FastifyAdapter } from '@nestjs/platform-fastify';

@Catch() class AdapterFilter implements ExceptionFilter {
  constructor(private readonly host: HttpAdapterHost) {}
  catch(e: unknown, h: ArgumentsHost) {
    const status = e instanceof HttpException ? e.getStatus() : 500;
    this.host.httpAdapter.reply(h.switchToHttp().getResponse(), { via: 'httpAdapter.reply', message: (e as Error).message }, status);
  }
}
@Injectable() class Mw implements NestMiddleware { use() { throw new ForbiddenException('mw says no'); } }
@Controller() class C { @Get('mw') mw() { return 'never'; } @Get('boom') boom() { throw new ForbiddenException('handler says no'); } }
@Module({ controllers: [C] })
class AppModule implements NestModule { configure(c: MiddlewareConsumer) { c.apply(Mw).forRoutes('mw'); } }

async function main() {
  for (const name of ['express', 'fastify']) {
    const app: any = name === 'fastify'
      ? await NestFactory.create(AppModule, new FastifyAdapter(), { logger: false })
      : await NestFactory.create(AppModule, { logger: false });
    app.useGlobalFilters(new AdapterFilter(app.get(HttpAdapterHost)));
    await app.listen(0, '127.0.0.1');
    for (const p of ['/mw', '/boom']) {
      const res = await fetch((await app.getUrl()) + p);
      console.log(name, p, res.status, await res.text());
    }
    await app.close();
  }
}
main().catch((e) => { console.error('FAILED', e); process.exit(1); });
