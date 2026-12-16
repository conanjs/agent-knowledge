import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { ConfigError } from '@shop/platform/config';
import { WorkerModule } from './worker.module';

/** Entry point of the worker program: a Nest application context, with no HTTP server. */
async function main(): Promise<void> {
  const app = await NestFactory.createApplicationContext(WorkerModule.forRoot(process.env));
  app.enableShutdownHooks();
}

main().catch((error: unknown) => {
  console.error(error instanceof ConfigError ? error.message : error);
  process.exit(1);
});
