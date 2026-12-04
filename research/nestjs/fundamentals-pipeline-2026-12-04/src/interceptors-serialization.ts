import 'reflect-metadata';
import {
  CallHandler, ClassSerializerInterceptor, Controller, ExecutionContext, Get, Injectable, Module, NestInterceptor,
  RequestTimeoutException, Res, SerializeOptions, StandardSchemaSerializerInterceptor, UseInterceptors,
} from '@nestjs/common';
import { APP_INTERCEPTOR, NestFactory } from '@nestjs/core';
import { Exclude, Expose } from 'class-transformer';
import { Observable, of, throwError, TimeoutError } from 'rxjs';
import { catchError, finalize, map, tap, timeout } from 'rxjs/operators';
import { z } from 'zod';
import { call, CaptureLogger, header, section, sleep } from './util';

function Tracer(name: string) {
  @Injectable()
  class T implements NestInterceptor {
    intercept(_ctx: ExecutionContext, next: CallHandler): Observable<unknown> {
      console.log(`  ${name}: before`);
      return next.handle().pipe(
        map((v) => { console.log(`  ${name}: after (map) value=${JSON.stringify(v)}`); return v; }),
        tap({ error: (e) => console.log(`  ${name}: tap error callback (${e.message})`) }),
        finalize(() => console.log(`  ${name}: finalize`)),
      );
    }
  }
  Object.defineProperty(T, 'name', { value: name });
  return T;
}
const GlobalI = Tracer('global'), ControllerI = Tracer('controller'), MethodI = Tracer('method');

@Injectable() class WrapInterceptor implements NestInterceptor {
  intercept(_c: ExecutionContext, next: CallHandler) { return next.handle().pipe(map((data) => ({ data }))); }
}
let cachedHandlerRuns = 0;
@Injectable() class CacheInterceptor implements NestInterceptor {
  intercept(_c: ExecutionContext, next: CallHandler) { return of({ cached: true }); }
}
@Injectable() class TimeoutInterceptor implements NestInterceptor {
  intercept(_c: ExecutionContext, next: CallHandler) {
    return next.handle().pipe(timeout(100), catchError((e) => throwError(() => (e instanceof TimeoutError ? new RequestTimeoutException() : e))));
  }
}

class UserEntity {
  id: number; email: string;
  @Exclude() password: string;
  @Expose() get label() { return `user-${this.id}`; }
  constructor(p: Partial<UserEntity>) { Object.assign(this, p); }
}
const row = { id: 1, email: 'a@example.test', password: 'secret-hash' };
const userSchema = z.object({ id: z.number(), email: z.string() });

@Controller('i')
@UseInterceptors(ControllerI)
class InterceptController {
  @Get('order') @UseInterceptors(MethodI) order() { console.log('  handler runs'); return { ok: 1 }; }
  @Get('throw') @UseInterceptors(MethodI) boom() { console.log('  handler runs'); throw new Error('handler failed'); }
}
@Controller('m')
class MappingController {
  @Get('wrap') @UseInterceptors(WrapInterceptor) wrap() { return { id: 1 }; }
  @Get('res') @UseInterceptors(WrapInterceptor) res(@Res() res: any) { res.json({ id: 1 }); }
  @Get('passthrough') @UseInterceptors(WrapInterceptor) pass(@Res({ passthrough: true }) res: any) { res.setHeader('x-lab', '1'); return { id: 1 }; }
  @Get('cache') @UseInterceptors(CacheInterceptor) cache() { cachedHandlerRuns++; return { cached: false }; }
  @Get('slow') @UseInterceptors(TimeoutInterceptor) async slow() { await sleep(300); return 'late'; }
}
@Controller('s')
@UseInterceptors(ClassSerializerInterceptor)
class ClassSerializerController {
  @Get('instance') instance() { return new UserEntity(row); }
  @Get('plain') plain() { return { ...row }; }
  @Get('wrapped') wrapped() { return { user: new UserEntity(row) }; }
  @Get('typed') @SerializeOptions({ type: UserEntity }) typed(): UserEntity { return { ...row } as UserEntity; }
}
@Controller('z')
@UseInterceptors(StandardSchemaSerializerInterceptor)
class SchemaSerializerController {
  @Get('one') @SerializeOptions({ schema: userSchema }) one() { return { ...row }; }
  @Get('many') @SerializeOptions({ schema: userSchema }) many() { return [{ ...row }, { ...row, id: 2 }]; }
  @Get('bad') @SerializeOptions({ schema: userSchema }) bad() { return { id: 'x', password: 'p' }; }
  @Get('none') none() { return { ...row }; }
}

@Module({
  controllers: [InterceptController, MappingController, ClassSerializerController, SchemaSerializerController],
  providers: [{ provide: APP_INTERCEPTOR, useClass: GlobalI }],
})
class AppModule {}

async function main() {
  header('interceptors-serialization', ['@nestjs/core', 'rxjs', 'class-transformer', 'zod']);
  const app = await NestFactory.create(AppModule, { logger: new CaptureLogger() });
  await app.listen(0);
  const base = await app.getUrl();
  section('order of global, controller and method interceptors');
  await call(base, 'GET', '/i/order');
  section('handler throws');
  await call(base, 'GET', '/i/throw');
  section('response mapping, @Res(), passthrough, short-circuit, timeout');
  await call(base, 'GET', '/m/wrap');
  await call(base, 'GET', '/m/res');
  await call(base, 'GET', '/m/passthrough');
  await call(base, 'GET', '/m/cache');
  console.log(`cache handler runs: ${cachedHandlerRuns}`);
  await call(base, 'GET', '/m/slow');
  section('ClassSerializerInterceptor');
  await call(base, 'GET', '/s/instance');
  await call(base, 'GET', '/s/plain');
  await call(base, 'GET', '/s/wrapped');
  await call(base, 'GET', '/s/typed');
  section('StandardSchemaSerializerInterceptor with Zod');
  await call(base, 'GET', '/z/one');
  await call(base, 'GET', '/z/many');
  await call(base, 'GET', '/z/bad');
  await call(base, 'GET', '/z/none');
  await app.close();
}
main();
