// Child process for M4: the relay publishes one event and the process dies before the row is marked as sent.
import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { OutboxRelay } from '../src/platform/outbox';
import { WorkerModule } from '../src/worker.module';
import { labVars } from './common';

async function main(): Promise<void> {
  const ctx = await NestFactory.createApplicationContext(WorkerModule.forRoot(labVars, { relayLoop: false, consumer: false }), { logger: false });
  const relay = ctx.get(OutboxRelay, { strict: false });
  relay.afterPublish = () => {
    console.log('published to the stream; the process dies here, before the UPDATE that marks the row');
    process.exit(137);
  };
  await relay.relayOnce();
}
void main();
