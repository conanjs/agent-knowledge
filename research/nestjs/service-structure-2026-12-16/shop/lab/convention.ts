// Layout (b): a folder per business area, boundaries by convention. Needs PostgreSQL.
// A module that stands for "code in the orders area" reaches inventory's table by importing the
// entity file and registering it again with TypeOrmModule.forFeature. Nest's `exports` does not object.
import { Injectable, Module } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { InjectRepository, TypeOrmModule } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { InventoryModule, InventoryService } from '../src/areas/inventory';
import { StockEntity } from '../src/areas/inventory/stock.entity'; // the deep import
import { parseSku } from '../src/kernel';
import { SettingsModule, loadSettings } from '../src/platform/config';
import { DatabaseModule, databaseSection, inTransaction } from '../src/platform/database';
import { errorLine, labVars, resetDatabase, title, versions } from './common';

@Injectable()
class OrdersShortcut {
  constructor(@InjectRepository(StockEntity) readonly stock: Repository<StockEntity>) {}
}

@Module({
  imports: [
    SettingsModule.forRoot(loadSettings(labVars, [databaseSection])),
    DatabaseModule.forRoot(),
    InventoryModule, // exports InventoryService only
    TypeOrmModule.forFeature([StockEntity]), // "orders" registers inventory's entity for itself
  ],
  providers: [OrdersShortcut],
})
class Root {}

async function main(): Promise<void> {
  await versions();
  title('S8', "boundaries by convention: another area registers inventory's entity and writes its table");
  await resetDatabase();
  const ctx = await NestFactory.createApplicationContext(Root, { logger: false, abortOnError: false });
  console.log('the application started');
  const inventory = ctx.get(InventoryService);
  const ds = ctx.get(DataSource);
  const viaFacade = await inTransaction(ds, (tx) => inventory.take(tx, parseSku('pen'), 15)).then(() => 'ok', errorLine);
  console.log('through the facade, take(pen, 15) of 10 ->', viaFacade);
  await ctx.get(OrdersShortcut).stock.decrement({ sku: 'pen' }, 'onHand', 15);
  console.log('through the repository registered by the other module ->', JSON.stringify(await ds.query(`SELECT sku, on_hand FROM stock WHERE sku = 'pen'`)));
  await ctx.close();
}
main().catch((e) => { console.error(e); process.exit(1); });
