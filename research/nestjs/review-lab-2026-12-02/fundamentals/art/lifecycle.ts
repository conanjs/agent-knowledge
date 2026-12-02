import 'reflect-metadata';
import { Injectable, Module, OnApplicationShutdown, OnModuleInit } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { Pool } from 'pg';
@Module({}) class AppModule {}
// ---- block copied verbatim from lifecycle-events.md ----
@Injectable()
class DbPool implements OnModuleInit, OnApplicationShutdown {
  private readonly pool = new Pool();                                  // for example pg's Pool
  async onModuleInit() { await this.pool.query('SELECT 1'); }         // awaited before dependents init
  async onApplicationShutdown(signal?: string) { await this.pool.end(); } // after the HTTP server closed
}
// main.ts
async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  app.enableShutdownHooks();   // without this, SIGTERM runs no hook
  await app.listen(3000);
}
bootstrap();
