import 'reflect-metadata';
import { Controller, Module } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { ClientProxyFactory, Ctx, EventPattern, MessagePattern, MicroserviceOptions, NatsContext, Payload, Transport } from '@nestjs/microservices';
import { lastValueFrom, timeout } from 'rxjs';
import { CaptureLogger, header, section, sleep } from './util';

const NATS = process.env.NATS_URL ?? 'nats://nats:4222';
const received: string[] = [];
function makeModule(name: string) {
  @Controller()
  class C {
    @MessagePattern('math.sum') sum(@Payload() d: number[], @Ctx() ctx: NatsContext) { return { by: name, subject: ctx.getSubject(), sum: d.reduce((a, b) => a + b, 0), meta: ctx.getMetadata?.() ?? null }; }
    @MessagePattern('time.us.*') time(@Payload() d: unknown, @Ctx() ctx: NatsContext) { return { by: name, subject: ctx.getSubject() }; }
    @EventPattern('order.created') created(@Payload() d: any) { received.push(`${name} got order ${d.id}`); }
  }
  @Module({ controllers: [C] }) class M {}
  return M;
}
async function server(name: string, queue?: string) {
  const app = await NestFactory.createMicroservice<MicroserviceOptions>(makeModule(name), { transport: Transport.NATS, options: { servers: [NATS], queue }, logger: new CaptureLogger() });
  await app.listen();
  return app;
}

async function main() {
  header('nats', ['@nestjs/microservices', '@nats-io/transport-node', '@nats-io/nats-core']);
  const client = ClientProxyFactory.create({ transport: Transport.NATS, options: { servers: [NATS] } });
  client.setOnDispatchHook((packet: any) => { packet.metadata = { 'x-correlation-id': 'corr-7' }; });

  section('two servers without a queue group');
  let a = await server('A'), b = await server('B');
  console.log(`send math.sum: ${JSON.stringify(await lastValueFrom(client.send('math.sum', [1, 2, 3])))}`);
  console.log(`send time.us.east (handler pattern time.us.*): ${JSON.stringify(await lastValueFrom(client.send('time.us.east', {})))}`);
  received.length = 0;
  for (let i = 1; i <= 4; i++) client.emit('order.created', { id: i });
  await sleep(500);
  console.log(`events: ${received.length} deliveries for 4 emits: ${received.sort().join('; ')}`);
  await a.close(); await b.close();

  section("two servers in queue group 'orders'");
  a = await server('A', 'orders'); b = await server('B', 'orders');
  received.length = 0;
  for (let i = 1; i <= 6; i++) client.emit('order.created', { id: i });
  await sleep(500);
  console.log(`events: ${received.length} deliveries for 6 emits: ${received.sort().join('; ')}`);
  const answers: string[] = [];
  for (let i = 0; i < 6; i++) answers.push((await lastValueFrom(client.send('math.sum', [i]))).by);
  console.log(`6 requests answered by: ${answers.join(',')}`);
  await a.close(); await b.close();

  section('no server listening: send(), observed for 3 s with timeout(3000)');
  try { await lastValueFrom(client.send('math.sum', [1]).pipe(timeout(3000))); console.log('answered (unexpected)'); }
  catch (e: any) { console.log(`error ${e?.constructor?.name}: ${e?.message}`); }
  await client.close();
}
main();
