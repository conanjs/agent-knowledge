// Child process for M6: the consumer handles one entry (the transaction commits) and dies before XACK.
import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { RedisStreamConsumer } from '../src/platform/redis';
import { WorkerModule } from '../src/worker.module';
import { labVars } from './common';

async function main(): Promise<void> {
  const ctx = await NestFactory.createApplicationContext(WorkerModule.forRoot(labVars, { relayLoop: false }), { logger: false, abortOnError: false });
  ctx.get(RedisStreamConsumer, { strict: false }).beforeAck = () => {
    console.log('handled and committed; the process dies here, before XACK');
    process.exit(137);
  };
}
void main();
