// R4 to R6 of the lab: data shapes at the HTTP edge, the transaction, the read model.
// Needs PostgreSQL on 127.0.0.1:56550.
import { Body, Controller, Injectable, Module, Post, type Type } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { InjectRepository, TypeOrmModule } from '@nestjs/typeorm';
import { ClsPluginTransactional, Transactional, TransactionHost } from '@nestjs-cls/transactional';
import { TransactionalAdapterTypeOrm } from '@nestjs-cls/transactional-adapter-typeorm';
import { ClsModule } from 'nestjs-cls';
import { DataSource, type EntityManager, Repository } from 'typeorm';
import { ApiModule } from '../src/api.module';
import { setUpApi } from '../src/api.setup';
import { InventoryService } from '../src/areas/inventory';
import { StockEntity } from '../src/areas/inventory/stock.entity';
import { OrdersService } from '../src/areas/orders';
import { OrderResponse } from '../src/areas/orders/dto/order.response';
import { OrderEntity } from '../src/areas/orders/order.entity';
import { parseSku } from '../src/kernel';
import { SettingsModule, loadSettings } from '../src/platform/config';
import { DatabaseModule, StatementCounter, databaseSection } from '../src/platform/database';
import { OrderSummariesQuery } from '../src/queries/order-summaries';
import { FakeProvider } from '../test/fakes/fake-provider';
import { PORTS, errorLine, labVars, openDataSource, resetDatabase, state, title, versions } from './common';

const api = `http://127.0.0.1:${PORTS.api}`;

async function send(path: string, body: string, contentType = 'application/json'): Promise<string> {
  const r = await fetch(api + path, { method: 'POST', headers: { 'content-type': contentType }, body });
  return `${r.status} ${(await r.text()).slice(0, 330)}`;
}

// ---- R4 alternatives: a controller that binds the body to the entity, and pipes with weaker options ----
@Controller('lab')
class BindEntityController {
  constructor(@InjectRepository(OrderEntity) private readonly orders: Repository<OrderEntity>) {}

  @Post('entity')
  async create(@Body() order: OrderEntity): Promise<OrderEntity> {
    return this.orders.save(order); // the body is the business type, and it is returned as the response
  }
}
// Lab modules are built inside functions, so that each registers its data source only when its scenario runs.
function bindEntityModule(): Type<unknown> {
  @Module({
    imports: [SettingsModule.forRoot(loadSettings(labVars, [databaseSection])), DatabaseModule.forRoot(), TypeOrmModule.forFeature([OrderEntity])],
    controllers: [BindEntityController],
  })
  class BindEntityModule {}
  return BindEntityModule;
}

// ---- R5 alternatives ----
/** Explicit style without the Tx brand: the parameter type is the plain EntityManager. */
async function takeStockUnbranded(manager: EntityManager, sku: string, qty: number): Promise<number> {
  const row = await manager.getRepository(StockEntity).findOneByOrFail({ sku });
  await manager.getRepository(StockEntity).decrement({ sku }, 'onHand', qty);
  return row.unitPriceCents;
}
async function placeUnbranded(ds: DataSource, slip: boolean, sku: string, qty: number): Promise<void> {
  await ds.transaction(async (manager) => {
    // The slip: the pool's manager is passed where the transaction's was meant. Both are EntityManager, so it compiles.
    const price = await takeStockUnbranded(slip ? ds.manager : manager, sku, qty);
    await manager.getRepository(OrderEntity).insert({ sku, qty, totalCents: price * qty, paymentToken: null });
    if (price * qty > 1000) throw new Error('payment declined');
  });
}

/** Implicit style: the transaction travels in AsyncLocalStorage (@nestjs-cls/transactional). */
@Injectable()
class ClsStockStore {
  constructor(
    private readonly txHost: TransactionHost<TransactionalAdapterTypeOrm>,
    @InjectRepository(StockEntity) private readonly injected: Repository<StockEntity>,
  ) {}
  async take(sku: string, qty: number): Promise<number> {
    const row = await this.txHost.tx.getRepository(StockEntity).findOneByOrFail({ sku });
    await this.txHost.tx.getRepository(StockEntity).decrement({ sku }, 'onHand', qty);
    return row.unitPriceCents;
  }
  /** The slip: the repository Nest injected is used. It is not part of the transaction. */
  async takeThroughInjectedRepository(sku: string, qty: number): Promise<number> {
    const row = await this.injected.findOneByOrFail({ sku });
    await this.injected.decrement({ sku }, 'onHand', qty);
    return row.unitPriceCents;
  }
}
@Injectable()
class ClsOrders {
  constructor(
    private readonly txHost: TransactionHost<TransactionalAdapterTypeOrm>,
    private readonly stock: ClsStockStore,
  ) {}
  @Transactional()
  async place(sku: string, qty: number, slip: boolean): Promise<void> {
    const price = slip ? await this.stock.takeThroughInjectedRepository(sku, qty) : await this.stock.take(sku, qty);
    await this.txHost.tx.getRepository(OrderEntity).insert({ sku, qty, totalCents: price * qty, paymentToken: null });
    if (price * qty > 1000) throw new Error('payment declined');
  }
}
function clsModule(): Type<unknown> {
  @Module({
    imports: [
      SettingsModule.forRoot(loadSettings(labVars, [databaseSection])),
      DatabaseModule.forRoot(),
      TypeOrmModule.forFeature([StockEntity, OrderEntity]),
      ClsModule.forRoot({
        plugins: [new ClsPluginTransactional({ adapter: new TransactionalAdapterTypeOrm({ dataSourceToken: DataSource }) })],
      }),
    ],
    providers: [ClsStockStore, ClsOrders],
  })
  class ClsModuleUnderTest {}
  return ClsModuleUnderTest;
}

async function main(): Promise<void> {
  await versions();
  const provider = new FakeProvider({ declineOver: 1000 });
  await provider.listen(PORTS.provider);
  const ds = await openDataSource();

  // ------------------------------------------------------------------ R4
  title('R4.1', 'request DTO with ValidationPipe { whitelist, forbidNonWhitelisted, transform }, body limit 256 bytes');
  await resetDatabase();
  const counter = new StatementCounter();
  const app = await NestFactory.create<NestExpressApplication>(
    ApiModule.forRoot({ ...labVars, HTTP_BODY_LIMIT_BYTES: '256', ORDERS_MAX_QTY: '8' }, { databaseLogger: counter }),
    { logger: false },
  );
  setUpApi(app);
  await app.listen(PORTS.api, '127.0.0.1');
  console.log('valid body                ->', await send('/orders', '{"sku":"pen","qty":2}'));
  console.log('unknown fields            ->', await send('/orders', '{"sku":"pen","qty":1,"id":999,"totalCents":1,"paymentToken":"forged"}'));
  console.log('wrong type (qty "2")      ->', await send('/orders', '{"sku":"pen","qty":"2"}'));
  console.log('three problems            ->', await send('/orders', '{"sku":"PEN!","qty":0,"note":"x"}'));
  console.log('not JSON                  ->', await send('/orders', '{"sku":'));
  console.log('text/plain body           ->', await send('/orders', '{"sku":"pen","qty":1}', 'text/plain'));
  console.log('1,000-byte body           ->', await send('/orders', JSON.stringify({ sku: 'pen', qty: 1, pad: 'x'.repeat(970) })));
  title('R4.2', 'status codes of business refusals (DomainErrorFilter)');
  console.log('qty over ORDERS_MAX_QTY=8 ->', await send('/orders', '{"sku":"pen","qty":9}'));
  console.log('unknown SKU               ->', await send('/orders', '{"sku":"cup","qty":1}'));
  console.log('more than in stock        ->', await send('/orders', '{"sku":"ink","qty":5}'));
  console.log('payment declined (1,050)  ->', await send('/orders', '{"sku":"pen","qty":7}'));
  await provider.close();
  console.log('provider not reachable    ->', await send('/orders', '{"sku":"pen","qty":1}'));
  await provider.listen(PORTS.provider);
  await ds.query(`ALTER TABLE orders RENAME TO orders_gone`);
  console.log('database error (500)      ->', await send('/orders', '{"sku":"pen","qty":1}'));
  await ds.query(`ALTER TABLE orders_gone RENAME TO orders`);
  console.log('state                     ->', await state(ds));

  // ------------------------------------------------------------------ R6 (same application, statements counted)
  title('R6', 'a screen over two areas: the facades in a loop against the read model');
  const orders = app.get(OrdersService);
  const inventory = app.get(InventoryService);
  for (let i = 0; i < 4; i += 1) await orders.place({ sku: parseSku('pen'), qty: 1 });
  counter.reset();
  const viaFacades = [];
  for (const o of await orders.recent(5)) {
    const p = await inventory.product(parseSku(o.sku));
    viaFacades.push({ orderId: o.id, sku: o.sku, name: p!.name, qty: o.qty, inStock: p!.onHand });
  }
  console.log(`through the facades: ${viaFacades.length} rows, ${counter.count} statements`);
  counter.reset();
  const viaReadModel = await app.get(OrderSummariesQuery).recent(5);
  console.log(`through the read model: ${viaReadModel.length} rows, ${counter.count} statement`);
  console.log('same rows:', JSON.stringify(viaFacades) === JSON.stringify(viaReadModel));
  console.log('first row:', JSON.stringify(viaReadModel[0]));
  console.log('the statement:', counter.statements[0].replace(/\s+/g, ' '));
  await app.close();

  // ------------------------------------------------------------------ R4.3
  title('R4.3', 'the body bound straight to the entity, no pipe, entity returned');
  await resetDatabase();
  const loose = await NestFactory.create<NestExpressApplication>(bindEntityModule(), { logger: false });
  await loose.listen(PORTS.api, '127.0.0.1');
  console.log('forged fields ->', await send('/lab/entity', '{"sku":"pen","qty":1,"id":999,"totalCents":1,"paymentToken":"forged"}'));
  console.log('row in the database:', JSON.stringify(await ds.query(`SELECT id, sku, qty, total_cents, payment_token FROM orders`)));
  console.log('wrong type    ->', await send('/lab/entity', '{"sku":"pen","qty":"many","totalCents":1}'));
  const withEntity = await new DataSource({ ...ds.options, entities: [OrderEntity] }).initialize();
  const saved = await withEntity.getRepository(OrderEntity).findOneByOrFail({ id: 1 });
  await withEntity.destroy();
  console.log('entity as JSON      :', JSON.stringify(saved));
  console.log('response DTO as JSON:', JSON.stringify(OrderResponse.from(saved)));
  await loose.close();

  // ------------------------------------------------------------------ R5
  title('R5.1', 'explicit transaction (the final code): OrdersService.place passes its Tx to inventory');
  await resetDatabase();
  const app2 = await NestFactory.create<NestExpressApplication>(ApiModule.forRoot(labVars), { logger: false });
  setUpApi(app2);
  await app2.init();
  const svc = app2.get(OrdersService);
  console.log('start                                  ', await state(ds));
  await svc.place({ sku: parseSku('pen'), qty: 2 });
  console.log('after an accepted order of 2           ', await state(ds));
  console.log('place(pen, 7) ->', await svc.place({ sku: parseSku('pen'), qty: 7 }).then(() => 'ok', errorLine));
  console.log('after the declined order               ', await state(ds));
  await app2.close();

  title('R5.2', 'explicit, parameter typed EntityManager (no brand), the pool manager passed by mistake');
  await resetDatabase();
  const plain = await new DataSource({ ...ds.options, entities: [StockEntity, OrderEntity] }).initialize();
  console.log('correct call: place(pen, 7) ->', await placeUnbranded(plain, false, 'pen', 7).then(() => 'ok', errorLine));
  console.log('after the declined order (correct)     ', await state(ds));
  console.log('slip:         place(pen, 7) ->', await placeUnbranded(plain, true, 'pen', 7).then(() => 'ok', errorLine));
  console.log('after the declined order (slip)        ', await state(ds));
  await plain.destroy();

  title('R5.3', 'implicit transaction in AsyncLocalStorage (@nestjs-cls/transactional @Transactional)');
  await resetDatabase();
  const ctx = await NestFactory.createApplicationContext(clsModule(), { logger: false });
  const cls = ctx.get(ClsOrders);
  console.log('correct: place(pen, 7) ->', await cls.place('pen', 7, false).then(() => 'ok', errorLine));
  console.log('after the declined order (correct)     ', await state(ds));
  console.log('slip:    place(pen, 7) ->', await cls.place('pen', 7, true).then(() => 'ok', errorLine));
  console.log('after the declined order (slip)        ', await state(ds));
  await ctx.close();

  await ds.destroy();
  await provider.close();
}
main().catch((e) => { console.error(e); process.exit(1); });
