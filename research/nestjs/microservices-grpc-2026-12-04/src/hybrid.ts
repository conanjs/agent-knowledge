import 'reflect-metadata';
import { CallHandler, Controller, ExecutionContext, Get, Injectable, Module, NestInterceptor } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { ClientProxyFactory, MessagePattern, MicroserviceOptions, Transport } from '@nestjs/microservices';
import { lastValueFrom } from 'rxjs';
import { map } from 'rxjs/operators';
import { call, CaptureLogger, header, section } from './util';

@Injectable() class TagInterceptor implements NestInterceptor {
  intercept(ctx: ExecutionContext, next: CallHandler) { return next.handle().pipe(map((v) => ({ taggedBy: `global interceptor (${ctx.getType()})`, v }))); }
}
@Controller()
class BothController {
  @Get('ping') http() { return 'pong over http'; }
  @MessagePattern('ping') rpc() { return 'pong over tcp'; }
}
@Module({ controllers: [BothController] }) class AppModule {}

async function run(inheritAppConfig: boolean, port: number) {
  section(`hybrid app, useGlobalInterceptors before connectMicroservice, inheritAppConfig: ${inheritAppConfig}`);
  const app = await NestFactory.create(AppModule, { logger: new CaptureLogger() });
  app.useGlobalInterceptors(new TagInterceptor());
  app.connectMicroservice<MicroserviceOptions>({ transport: Transport.TCP, options: { host: '127.0.0.1', port } }, { inheritAppConfig });
  await app.listen(0, '127.0.0.1');
  await app.startAllMicroservices();
  await call(await app.getUrl(), 'GET', '/ping');
  const client = ClientProxyFactory.create({ transport: Transport.TCP, options: { host: '127.0.0.1', port } });
  console.log(`TCP send('ping') -> ${JSON.stringify(await lastValueFrom(client.send('ping', {})))}`);
  await client.close();
  await app.close();
}
async function main() {
  header('hybrid', ['@nestjs/microservices']);
  await run(false, 4201);
  await run(true, 4202);
}
main();
