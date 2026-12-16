import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { OrdersCycleModule } from './a-orders.module';
import { InventoryCycleService } from './b-inventory.module';

async function main(): Promise<void> {
  console.log('design:paramtypes of InventoryCycleService:', Reflect.getMetadata('design:paramtypes', InventoryCycleService));
  const ctx = await NestFactory.createApplicationContext(OrdersCycleModule, { logger: false, abortOnError: false });
  console.log('started');
  await ctx.close();
}
main().catch((error: Error) => console.log(`${error.constructor.name}: ${error.message.trim().split('\n').slice(0, 9).join('\n')}`));
