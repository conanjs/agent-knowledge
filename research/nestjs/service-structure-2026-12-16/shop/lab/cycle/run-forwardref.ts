import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { OrdersFwdModule, OrdersFwdService } from './c-orders.module';

async function main(): Promise<void> {
  const ctx = await NestFactory.createApplicationContext(OrdersFwdModule, { logger: false, abortOnError: false });
  const orders = ctx.get(OrdersFwdService);
  console.log('started; orders.inventory.orders === orders:', orders.inventory.orders === orders);
  await ctx.close();
}
main().catch((error: Error) => console.log(`${error.constructor.name}: ${error.message.trim().split('\n').slice(0, 9).join('\n')}`));
