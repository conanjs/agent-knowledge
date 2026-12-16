import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';

// Lab driver: starts the layer-folder application on 127.0.0.1:56564, orders 15 pens of 10, prints the stock.
async function main(): Promise<void> {
  const app = await NestFactory.create(AppModule, { logger: false });
  await app.listen(56564, '127.0.0.1');
  const base = 'http://127.0.0.1:56564';
  const r = await fetch(`${base}/orders`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ sku: 'pen', qty: 15 }) });
  console.log(`POST /orders {"sku":"pen","qty":15} -> ${r.status} ${await r.text()}`);
  console.log(`GET /stock/pen -> ${await (await fetch(`${base}/stock/pen`)).text()}`);
  await app.close();
}
void main();
