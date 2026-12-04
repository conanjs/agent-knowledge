import 'reflect-metadata';
import { Controller, Inject, Module, OnModuleInit } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import {
  ClientGrpc, ClientsModule, GrpcExceptionFilter, GrpcException, GrpcMethod, GrpcNotFoundException, GrpcStatus,
  MicroserviceOptions, RpcException, Transport,
} from '@nestjs/microservices';
import { Metadata } from '@grpc/grpc-js';
import { lastValueFrom, Observable } from 'rxjs';
import { CaptureLogger, header, section } from './util';

const PROTO = '/lab/proto/hero.proto';
@Controller()
class HeroesController {
  @GrpcMethod('HeroesService', 'FindOne')
  findOne(data: any, metadata: Metadata) {
    const trace = metadata.get('x-trace')[0];
    if (data.id === 1) { const echo = `${JSON.stringify(data)} meta=${trace ?? '-'}`; return { id: 1, name: 'Ada', echoedTraceId: echo, echoed_trace_id: echo }; }
    if (data.id === 404) throw new GrpcNotFoundException(`Hero ${data.id} not found`);
    if (data.id === 429) throw new GrpcException('Rate limit exceeded', GrpcStatus.RESOURCE_EXHAUSTED);
    if (data.id === 7) throw new RpcException({ code: GrpcStatus.PERMISSION_DENIED, message: 'not yours' });
    if (data.id === 8) throw new RpcException('plain rpc exception');
    throw new Error('database password is hunter2');
  }
}
@Module({ controllers: [HeroesController] }) class ServerModule {}

interface HeroesService { findOne(req: { id: number; traceId?: string; trace_id?: string }, md?: Metadata): Observable<any>; }

async function client(port: number, keepCase: boolean) {
  @Module({ imports: [ClientsModule.register([{ name: 'HERO', transport: Transport.GRPC, options: { package: 'hero', protoPath: PROTO, url: `127.0.0.1:${port}`, loader: { keepCase } } }])] })
  class ClientModule {}
  const app = await NestFactory.createApplicationContext(ClientModule, { logger: false });
  const svc = app.get<ClientGrpc>('HERO').getService<HeroesService>('HeroesService');
  return { app, svc };
}
async function ask(svc: HeroesService, req: any, md?: Metadata) {
  try { return `ok ${JSON.stringify(await lastValueFrom(svc.findOne(req, md)))}`; }
  catch (e: any) { return `error code=${e.code} (${GrpcStatus[e.code]}) details=${JSON.stringify(e.details)}`; }
}

async function server(port: number, withFilter: boolean, keepCase: boolean) {
  const app = await NestFactory.createMicroservice<MicroserviceOptions>(ServerModule, {
    transport: Transport.GRPC, options: { package: 'hero', protoPath: PROTO, url: `127.0.0.1:${port}`, loader: { keepCase } }, logger: new CaptureLogger(),
  });
  if (withFilter) app.useGlobalFilters(new GrpcExceptionFilter());
  await app.listen();
  return app;
}

async function main() {
  header('grpc', ['@nestjs/microservices', '@grpc/grpc-js', '@grpc/proto-loader']);
  for (const withFilter of [false, true]) {
    section(`exceptions, GrpcExceptionFilter: ${withFilter}`);
    const port = withFilter ? 5101 : 5100;
    const srv = await server(port, withFilter, false);
    const { app, svc } = await client(port, false);
    for (const id of [1, 404, 429, 7, 8, 500]) console.log(`FindOne(${id}): ${await ask(svc, { id })}`);
    await app.close(); await srv.close();
  }
  section('field names with an underscore (proto: trace_id), metadata');
  {
    const srv = await server(5102, true, false);
    const md = new Metadata(); md.set('x-trace', 'abc');
    const def = await client(5102, false);
    console.log(`client keepCase false, sends { id: 1, trace_id: 't1' }: ${await ask(def.svc, { id: 1, trace_id: 't1' }, md)}`);
    console.log(`client keepCase false, sends { id: 1, traceId: 't2' }: ${await ask(def.svc, { id: 1, traceId: 't2' }, md)}`);
    await def.app.close(); await srv.close();
    const srv2 = await server(5103, true, true);
    const kc = await client(5103, true);
    console.log(`both keepCase true, sends { id: 1, trace_id: 't3' }: ${await ask(kc.svc, { id: 1, trace_id: 't3' })}`);
    await kc.app.close(); await srv2.close();
  }
}
main();
