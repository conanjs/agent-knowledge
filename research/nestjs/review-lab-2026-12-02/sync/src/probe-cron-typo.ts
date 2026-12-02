// Does a @Cron() expression with a typo fail at startup or stay silent?
import 'reflect-metadata';
import { Injectable, Module } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { Cron, ScheduleModule } from '@nestjs/schedule';

const expr = process.env.EXPR ?? '61 * * * * *';
@Injectable() class Job { @Cron(expr, { name: 'typo' }) tick() {} }
@Module({ imports: [ScheduleModule.forRoot()], providers: [Job] }) class AppModule {}

async function main() {
  try {
    const app = await NestFactory.createApplicationContext(AppModule, { logger: false });
    console.log(`expression ${JSON.stringify(expr)}: application started`);
    await app.close();
  } catch (e: any) {
    console.log(`expression ${JSON.stringify(expr)}: startup failed: ${e.constructor.name}: ${e.message}`);
  }
}
main();
