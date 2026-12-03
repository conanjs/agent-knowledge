import 'reflect-metadata';
import { Controller, Get, Module, Param } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { sdk } from './otel.js';
import { versions } from './common.js';

@Controller('orders') class OrdersController { @Get(':id') findOne(@Param('id') id: string) { return { id }; } }
@Module({ controllers: [OrdersController] }) class AppModule {}

async function main() {
  versions('@nestjs/core', '@opentelemetry/sdk-node', '@opentelemetry/auto-instrumentations-node', '@opentelemetry/instrumentation-nestjs-core', '@opentelemetry/instrumentation-express');
  const app = await NestFactory.create(AppModule, { logger: false });
  await app.listen(0);
  const res = await fetch(`${await app.getUrl()}/orders/42`);
  console.log(`GET /orders/42 -> ${res.status} ${await res.text()}`);
  await new Promise((r) => setTimeout(r, 200));
  await app.close();
  await sdk.shutdown();
}
main();
