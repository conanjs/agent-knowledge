// Child process for E3: the API root module started without a WebSocket adapter, as an application and as a context.
import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { ApiModule } from '../src/api.module';
import { OrdersFeed } from '../src/areas/orders/orders.feed';
import { OrdersGateway } from '../src/areas/orders/orders.gateway';
import { labVars } from './common';

async function main(): Promise<void> {
  if (process.argv[2] === 'application') {
    const app = await NestFactory.create(ApiModule.forRoot(labVars), { logger: ['error'] });
    await app.init(); // no app.useWebSocketAdapter(...)
    console.log('init() returned');
    await app.close();
  } else {
    const ctx = await NestFactory.createApplicationContext(ApiModule.forRoot(labVars), { logger: ['error'] });
const feed = ctx.get(OrdersFeed, { strict: false });
    const listeners = (feed as unknown as { listeners: Set<unknown> }).listeners.size;
    console.log(`context created; OrdersGateway instance exists: ${ctx.get(OrdersGateway, { strict: false }) !== undefined}; listeners on the orders feed: ${listeners} (afterInit was not called)`);
    feed.subscribe(() => {
      throw new Error('a listener that fails');
    });
    feed.publish({ id: 1, sku: 'pen', qty: 1, totalCents: 150, paymentToken: 'tok' });
    console.log('OrdersFeed.publish() returned to the use case');
    await ctx.close();
  }
}
void main();
