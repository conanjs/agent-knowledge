import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { ApiModule } from './api.module';
import { setUpApi } from './api.setup';
import { ConfigError } from '@shop/platform/config';
import { HttpConfig } from '@shop/platform/http';

/** Entry point of the API program. The only place that reads process.env. */
async function main(): Promise<void> {
  const root = ApiModule.forRoot(process.env); // throws ConfigError before anything is built
  const app = await NestFactory.create<NestExpressApplication>(root);
  setUpApi(app);
  const http = app.get(HttpConfig);
  await app.listen(http.port, http.host);
}

main().catch((error: unknown) => {
  console.error(error instanceof ConfigError ? error.message : error);
  process.exit(1);
});
