// Re-checks NB-7 (APP_* vs useGlobal* order, which global filter wins), NB-8 (tap() on errors), NB-9 (Fastify-style filter on a middleware error).
import 'reflect-metadata';
import {
  ArgumentsHost, CallHandler, Catch, CanActivate, Controller, ExceptionFilter, ExecutionContext, ForbiddenException, Get,
  Injectable, MiddlewareConsumer, Module, NestInterceptor, NestMiddleware, NestModule,
} from '@nestjs/common';
import { APP_FILTER, APP_GUARD, APP_INTERCEPTOR, NestFactory } from '@nestjs/core';
import { FastifyAdapter } from '@nestjs/platform-fastify';
import { tap } from 'rxjs';

const seen: string[] = [];
class G implements CanActivate { constructor(private n: string) {} canActivate() { seen.push('guard ' + this.n); return true; } }
@Injectable() class AppGuard extends G { constructor() { super('APP_GUARD'); } }
@Injectable() class TapInterceptor implements NestInterceptor {
  intercept(_c: ExecutionContext, next: CallHandler) { return next.handle().pipe(tap(() => seen.push('tap ran'))); }
}
@Catch() class FastifyStyleFilter implements ExceptionFilter {
  constructor(private n: string) {}
  catch(e: any, host: ArgumentsHost) {
    const res = host.switchToHttp().getResponse();
    seen.push('filter ' + this.n + ' got: ' + (e?.message ?? e));
    res.code(e?.status ?? 500).send({ filter: this.n, message: e?.message }); // Fastify reply API
  }
}
@Catch() class ExpressStyleFilter implements ExceptionFilter {
  constructor(private n: string) {}
  catch(e: any, host: ArgumentsHost) {
    const res = host.switchToHttp().getResponse();
    seen.push('filter ' + this.n);
    res.status(e?.status ?? 500).json({ filter: this.n, message: e?.message });
  }
}
@Injectable() class AppFilter extends ExpressStyleFilter { constructor() { super('APP_FILTER'); } }
@Injectable() class Mw implements NestMiddleware { use() { throw new ForbiddenException('mw says no'); } }

@Controller() class C {
  @Get('ok') ok() { return 'ok'; }
  @Get('boom') boom() { throw new ForbiddenException('handler says no'); }
  @Get('mw') mw() { return 'never'; }
}
@Module({ controllers: [C], providers: [
  { provide: APP_GUARD, useClass: AppGuard }, { provide: APP_INTERCEPTOR, useClass: TapInterceptor },
] })
class ExpressModule {}
@Module({ controllers: [C], providers: [{ provide: APP_GUARD, useClass: AppGuard }, { provide: APP_FILTER, useClass: AppFilter }] })
class FilterModule {}
@Module({ controllers: [C] })
class FastifyModule implements NestModule { configure(c: MiddlewareConsumer) { c.apply(Mw).forRoutes('mw'); } }

async function call(app: any, path: string) {
  seen.length = 0;
  const res = await fetch((await app.getUrl()).replace('[::1]', '127.0.0.1') + path);
  console.log(' ', path, res.status, await res.text(), '|', seen.join(' -> '));
}

async function main() {
  console.log('--- Express: APP_GUARD + useGlobalGuards, tap interceptor');
  let app: any = await NestFactory.create(ExpressModule, { logger: false });
  app.useGlobalGuards(new G('useGlobalGuards'));
  await app.listen(0, '127.0.0.1');
  await call(app, '/ok'); await call(app, '/boom');
  await app.close();

  console.log('--- Express: APP_FILTER + useGlobalFilters (both catch everything)');
  app = await NestFactory.create(FilterModule, { logger: false });
  app.useGlobalFilters(new ExpressStyleFilter('useGlobalFilters'));
  await app.listen(0, '127.0.0.1');
  await call(app, '/boom');
  await app.close();

  console.log('--- Fastify: Fastify-style global filter, error thrown in module-bound middleware');
  app = await NestFactory.create(FastifyModule, new FastifyAdapter(), { logger: false });
  app.useGlobalFilters(new FastifyStyleFilter('global'));
  await app.listen(0, '127.0.0.1');
  await call(app, '/boom'); await call(app, '/mw');
  await app.close();
}
main().catch((e) => { console.error('FAILED', e); process.exit(1); });
