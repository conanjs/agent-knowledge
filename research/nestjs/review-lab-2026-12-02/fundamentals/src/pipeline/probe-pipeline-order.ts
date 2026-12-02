import 'reflect-metadata';
import {
  ArgumentsHost, CallHandler, CanActivate, Catch, Controller, ExceptionFilter, ExecutionContext, ForbiddenException, Get,
  HttpException, Injectable, MiddlewareConsumer, Module, NestInterceptor, NestModule, PipeTransform, Query, Scope,
  UseFilters, UseGuards, UseInterceptors, UsePipes,
} from '@nestjs/common';
import { APP_FILTER, APP_GUARD, APP_INTERCEPTOR, APP_PIPE, NestFactory } from '@nestjs/core';
import { FastifyAdapter } from '@nestjs/platform-fastify';
import { tap } from 'rxjs';

const platform = process.argv[2] ?? 'express';
let adapterRef: any;
let trace: string[] = [];
let fail = '';
const step = (name: string) => { trace.push(name); if (fail === name) throw new ForbiddenException(`failed at ${name}`); };

function guard(name: string, ret = true) {
  @Injectable() class G implements CanActivate { canActivate() { step(name); return fail === `${name} false` ? false : ret; } }
  return G;
}
function interceptor(name: string) {
  @Injectable() class I implements NestInterceptor {
    intercept(_c: ExecutionContext, next: CallHandler) { step(`${name} in`); return next.handle().pipe(tap(() => trace.push(`${name} out`))); }
  }
  return I;
}
function pipe(name: string) {
  @Injectable() class P implements PipeTransform { transform(v: any) { step(name); return v; } }
  return P;
}
function filter(name: string) {
  @Catch() class F implements ExceptionFilter {
    catch(ex: any, host: ArgumentsHost) {
      trace.push(name);
      const res: any = host.switchToHttp().getResponse();
      const status = ex instanceof HttpException ? ex.getStatus() : 500;
      const body = { filter: name, message: ex?.message };
      const style = process.env.FILTER_STYLE ?? platform;
      if (style === 'adapter') adapterRef!.reply(res, body, status);
      else if (style === 'fastify') res.code(status).send(body); else res.status(status).json(body);
    }
  }
  return F;
}

const GuardCtrl = guard('guard (controller)'), GuardRoute = guard('guard (route)');
const IcCtrl = interceptor('interceptor (controller)'), IcRoute = interceptor('interceptor (route)');
const PipeCtrl = pipe('pipe (controller)'), PipeRoute = pipe('pipe (route)'), PipeParam = pipe('pipe (param)');
const FilterCtrl = filter('filter (controller)'), FilterRoute = filter('filter (route)');

@Controller('order')
@UseGuards(GuardCtrl) @UseInterceptors(IcCtrl) @UsePipes(PipeCtrl) @UseFilters(FilterCtrl)
class OrderController {
  @Get()
  @UseGuards(GuardRoute) @UseInterceptors(IcRoute) @UsePipes(PipeRoute) @UseFilters(FilterRoute)
  get(@Query('q', PipeParam) q: string) { step('handler'); return { ok: true }; }
}

@Controller('plain')
class PlainController {
  @Get() get() { step('plain handler'); return { ok: true }; }
}

const scopedAppGuard = process.env.SCOPED_APP_GUARD === '1';
const scopedAppFilter = process.env.SCOPED_APP_FILTER === '1';
const AppGuard = guard('guard (APP_GUARD)');
const AppFilter = filter('filter (global, APP_FILTER)');
@Module({
  controllers: [OrderController, PlainController],
  providers: [
    scopedAppGuard ? { provide: APP_GUARD, useClass: AppGuard, scope: Scope.REQUEST } : { provide: APP_GUARD, useClass: AppGuard },
    { provide: APP_INTERCEPTOR, useClass: interceptor('interceptor (APP_INTERCEPTOR)') },
    { provide: APP_PIPE, useClass: pipe('pipe (APP_PIPE)') },
    scopedAppFilter ? { provide: APP_FILTER, useClass: AppFilter, scope: Scope.REQUEST } : { provide: APP_FILTER, useClass: AppFilter },
  ],
})
class AppModule implements NestModule {
  configure(c: MiddlewareConsumer) {
    c.apply((req: any, res: any, next: () => void) => { step('middleware (module-bound)'); next(); }).forRoutes(OrderController);
  }
}

async function main() {
  const app = platform === 'fastify'
    ? await NestFactory.create(AppModule, new FastifyAdapter(), { logger: false })
    : await NestFactory.create(AppModule, { logger: false });
  adapterRef = app.getHttpAdapter();
  app.use((req: any, res: any, next: () => void) => { trace.push('middleware (global, app.use)'); next(); });
  app.useGlobalGuards(new (guard('guard (useGlobalGuards)'))());
  app.useGlobalInterceptors(new (interceptor('interceptor (useGlobalInterceptors)'))());
  app.useGlobalPipes(new (pipe('pipe (useGlobalPipes)'))());
  app.useGlobalFilters(new (filter('filter (global, useGlobalFilters)'))());
  await app.listen(0, '127.0.0.1');
  const url = await app.getUrl();
  console.log(`platform=${platform} scopedAppGuard=${scopedAppGuard} filterStyle=${process.env.FILTER_STYLE ?? platform}`);
  const cases = process.env.CASES ? process.env.CASES.split(',') : ['', 'guard (route) false', 'pipe (param)', 'handler', 'interceptor (route) in', 'middleware (module-bound)'];
  for (const c of cases) {
    trace = []; fail = c;
    const r = await fetch(c === 'plain handler' ? `${url}/plain` : `${url}/order?q=1`);
    const body = await r.text();
    console.log(`\n--- fail=${c || 'none'} -> ${r.status} ${body}`);
    console.log(trace.join(' | '));
  }
  await app.close();
}
main();
