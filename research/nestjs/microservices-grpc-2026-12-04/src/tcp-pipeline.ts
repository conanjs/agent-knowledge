import 'reflect-metadata';
import {
  CallHandler, CanActivate, Controller, ExecutionContext, ForbiddenException, Injectable, Module, NestInterceptor,
  PipeTransform, UseGuards, UseInterceptors, UsePipes,
} from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import {
  ClientProxy, ClientProxyFactory, Ctx, EventPattern, MessagePattern, MicroserviceOptions, Payload, RpcException,
  TcpContext, Transport,
} from '@nestjs/microservices';
import { firstValueFrom, lastValueFrom, Observable, of, timeout } from 'rxjs';
import { tap, toArray } from 'rxjs/operators';
import { CaptureLogger, header, section, sleep } from './util';

const log: string[] = [];
let eventsSeen = 0;
let sumCalls = 0;
@Injectable() class Guard implements CanActivate {
  canActivate(ctx: ExecutionContext) { const data = ctx.switchToRpc().getData(); log.push(`guard (type=${ctx.getType()})`); return data?.deny !== true; }
}
@Injectable() class Interceptor implements NestInterceptor {
  intercept(_c: ExecutionContext, next: CallHandler): Observable<unknown> { log.push('interceptor before'); return next.handle().pipe(tap(() => log.push('interceptor after'))); }
}
@Injectable() class Pipe implements PipeTransform { transform(v: unknown) { log.push('pipe'); return v; } }

@Controller()
class MathController {
  @MessagePattern({ cmd: 'sum' }) sum(@Payload() data: number[]) { sumCalls++; return (data ?? []).reduce((a, b) => a + b, 0); }
  @MessagePattern({ cmd: 'stream' }) stream(): Observable<number> { return of(1, 2, 3); }
  @EventPattern('user_created') created(@Payload() data: unknown) { eventsSeen++; log.push(`event handler got ${JSON.stringify(data)}`); }
  @MessagePattern('rpc.string') rpcString() { throw new RpcException('Invalid credentials.'); }
  @MessagePattern('rpc.object') rpcObject() { throw new RpcException({ code: 'E_RATE', retryAfter: 5 }); }
  @MessagePattern('http.exception') httpException() { throw new ForbiddenException('nope'); }
  @MessagePattern('never') never() { return new Promise(() => {}); }
  @MessagePattern('meta') meta(@Ctx() ctx: TcpContext) { return { metadata: ctx.getMetadata() ?? null }; }
  @MessagePattern('pipeline') @UseGuards(Guard) @UseInterceptors(Interceptor) @UsePipes(Pipe)
  pipeline(@Payload() data: unknown) { log.push('handler'); return { ok: true, data }; }
}
@Module({ controllers: [MathController], providers: [Guard, Interceptor, Pipe] }) class AppModule {}

async function result(o: Observable<unknown>) {
  try { return `ok ${JSON.stringify(await lastValueFrom(o))}`; } catch (e: any) { return `error ${e?.constructor?.name} ${JSON.stringify(e?.message !== undefined && !(e instanceof Error) ? e : (e?.message ?? e))}`; }
}

async function main() {
  header('tcp-pipeline', ['@nestjs/microservices', 'rxjs']);
  const port = 4100;
  const server = await NestFactory.createMicroservice<MicroserviceOptions>(AppModule, { transport: Transport.TCP, options: { host: '127.0.0.1', port }, logger: new CaptureLogger() });
  server.registerPreRequestHook((ctx, next) => { log.push(`pre-request hook 1 (pattern data=${JSON.stringify(ctx.switchToRpc().getData())})`); return next(); });
  server.registerPreRequestHook((ctx, next) => {
    log.push('pre-request hook 2');
    if (ctx.switchToRpc().getData()?.block === true) { log.push('hook 2 did not call next()'); return of({ blockedByHook: true }); }
    return next();
  });
  await server.listen();
  server.registerPreRequestHook((_ctx, next) => { log.push('late hook (registered after listen)'); return next(); });
  const client: ClientProxy = ClientProxyFactory.create({ transport: Transport.TCP, options: { host: '127.0.0.1', port } });
  client.setOnDispatchHook((packet: any) => { packet.metadata = { 'x-correlation-id': 'corr-42' }; });

  section('send() is cold, emit() is hot');
  client.send({ cmd: 'sum' }, [1, 2]);            // not subscribed
  client.emit('user_created', { id: 7 });         // not subscribed
  await sleep(300);
  console.log(`sum handler calls without subscribe: ${sumCalls}; event handler calls without subscribe: ${eventsSeen}`);
  console.log(`send sum [1,2,3]: ${await result(client.send({ cmd: 'sum' }, [1, 2, 3]))}`);
  console.log(`send stream, all values: ${JSON.stringify(await lastValueFrom(client.send({ cmd: 'stream' }, {}).pipe(toArray())))}`);

  section('errors');
  console.log(`unknown pattern: ${await result(client.send('no.such.pattern', {}))}`);
  console.log(`RpcException(string): ${await result(client.send('rpc.string', {}))}`);
  console.log(`RpcException(object): ${await result(client.send('rpc.object', {}))}`);
  console.log(`ForbiddenException (an HttpException): ${await result(client.send('http.exception', {}))}`);
  console.log(`handler never answers, timeout(300): ${await result(client.send('never', {}).pipe(timeout(300)))}`);

  section('metadata from setOnDispatchHook');
  console.log(`meta: ${await result(client.send('meta', {}))}`);

  section('pipeline order with pre-request hooks');
  log.length = 0;
  console.log(`allowed: ${await result(client.send('pipeline', { n: 1 }))}`);
  console.log(`  order: ${log.join(' -> ')}`);
  log.length = 0;
  console.log(`guard returns false: ${await result(client.send('pipeline', { deny: true }))}`);
  console.log(`  order: ${log.join(' -> ')}`);
  log.length = 0;
  console.log(`hook does not call next(): ${await result(client.send('pipeline', { block: true }))}`);
  console.log(`  order: ${log.join(' -> ')}`);

  await client.close();
  await server.close();
}
main();
