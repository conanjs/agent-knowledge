import { Injectable, Module, OnApplicationShutdown, OnModuleInit } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
declare class Pool { query(sql: string): Promise<unknown>; end(): Promise<void>; } // stands in for pg's Pool
@Module({}) class AppModule {}
// ---- lifecycle-events.md, Mental model artifact after the fix ----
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
