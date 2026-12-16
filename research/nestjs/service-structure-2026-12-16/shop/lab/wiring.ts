// What a Nest module's `exports` protects, and how a port is bound. No database.
import 'reflect-metadata';
import { Global, Inject, Injectable, Module, type Type } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { bindPort } from '../src/platform/di';
import { title, versions } from './common';

async function start(root: Type<unknown>): Promise<{ get<T>(t: unknown): T; close(): Promise<void> } | string> {
  try {
    return (await NestFactory.createApplicationContext(root, { logger: false, abortOnError: false })) as never;
  } catch (error) {
    const e = error as Error;
    return `${e.constructor.name}: ${e.message.trim().split('\n')[0]}`;
  }
}

// ---- an "inventory" area: one exported facade, one private store ----
@Injectable()
class Store {
  static built = 0;
  constructor() {
    Store.built += 1;
  }
  stock = new Map([['pen', 10]]);
}
@Injectable()
class Inventory {
  constructor(readonly store: Store) {}
  take(sku: string, qty: number): void {
    const left = (this.store.stock.get(sku) ?? 0) - qty;
    if (left < 0) throw new Error('out of stock');
    this.store.stock.set(sku, left);
  }
}
@Module({ providers: [Inventory, Store], exports: [Inventory] })
class InventoryArea {}

async function main(): Promise<void> {
  await versions();

  title('W1', 'another module injects a provider the area does not export');
  {
    @Injectable()
    class Orders {
      constructor(readonly store: Store) {}
    }
    @Module({ imports: [InventoryArea], providers: [Orders] })
    class OrdersArea {}
    console.log(await start(OrdersArea));
  }

  title('W2', 'the same class, imported as a file and listed in the other module\'s own providers');
  {
    @Injectable()
    class Orders {
      constructor(readonly store: Store, readonly inventory: Inventory) {}
      takeWithoutTheRule(sku: string, qty: number): void {
        this.store.stock.set(sku, (this.store.stock.get(sku) ?? 0) - qty);
      }
    }
    @Module({ imports: [InventoryArea], providers: [Orders, Store] })
    class OrdersArea {}
    Store.built = 0;
    const ctx = await start(OrdersArea);
    if (typeof ctx === 'string') console.log(ctx);
    else {
      const orders = ctx.get<Orders>(Orders);
      console.log('started; Store instances built:', Store.built);
      console.log('orders.store === inventory.store:', orders.store === orders.inventory.store);
      orders.takeWithoutTheRule('pen', 15);
      console.log('orders\' own Store after taking 15 of 10:', orders.store.stock.get('pen'), '| inventory\'s Store:', orders.inventory.store.stock.get('pen'));
      await ctx.close();
    }
  }

  title('W3', 'the private class constructed with new, and the facade\'s private field read through a cast');
  {
    @Injectable()
    class Orders {
      constructor(readonly inventory: Inventory) {}
    }
    @Module({ imports: [InventoryArea], providers: [Orders] })
    class OrdersArea {}
    const ctx = await start(OrdersArea);
    if (typeof ctx !== 'string') {
      const orders = ctx.get<Orders>(Orders);
      console.log('new Store() outside the container:', new Store().stock.get('pen'));
      orders.inventory.store.stock.set('pen', -5); // `store` is a public readonly field of the exported facade
      console.log('inventory\'s stock after orders wrote through the facade\'s field:', orders.inventory.store.stock.get('pen'));
      await ctx.close();
    }
  }

  title('W4', 'a port declared as an interface');
  {
    interface StockPort {
      take(sku: string, qty: number): void;
    }
    @Injectable()
    class Orders {
      constructor(readonly stock: StockPort) {}
    }
    console.log('design:paramtypes of Orders:', (Reflect.getMetadata('design:paramtypes', Orders) as unknown[]).map((t) => (t as { name: string }).name));
    @Module({ imports: [InventoryArea], providers: [Orders] })
    class OrdersArea {}
    console.log(await start(OrdersArea));
  }

  // ---- the port as an abstract class, declared by the consuming area ----
  abstract class StockPort {
    abstract take(sku: string, qty: number): void;
  }
  @Injectable()
  class Orders {
    constructor(readonly stock: StockPort) {}
  }

  title('W5', 'the port bound in the providers of the root module');
  {
    @Module({ providers: [Orders] })
    class OrdersArea {}
    @Module({ imports: [InventoryArea, OrdersArea], providers: [{ provide: StockPort, useExisting: Inventory }] })
    class Root {}
    console.log(await start(Root));
  }

  title('W6', 'the port bound in an adapters module that the root hands to the area (useExisting)');
  {
    @Module({ imports: [InventoryArea], providers: [bindPort(StockPort, Inventory)], exports: [StockPort] })
    class OrdersAdapters {}
    @Module({ imports: [OrdersAdapters], providers: [Orders], exports: [Orders] })
    class OrdersArea {}
    @Module({ imports: [OrdersArea, InventoryArea] })
    class Root {}
    Store.built = 0;
    const ctx = await start(Root);
    if (typeof ctx === 'string') console.log(ctx);
    else {
      console.log('started; orders.stock === the exported Inventory:', ctx.get<Orders>(Orders).stock === ctx.get<Inventory>(Inventory), '| Store instances built:', Store.built);
      await ctx.close();
    }
  }

  title('W7', 'the same binding with useClass');
  {
    @Module({ imports: [InventoryArea], providers: [{ provide: StockPort, useClass: Inventory }], exports: [StockPort] })
    class OrdersAdapters {}
    @Module({ imports: [OrdersAdapters], providers: [Orders], exports: [Orders] })
    class OrdersArea {}
    @Module({ imports: [OrdersArea, InventoryArea] })
    class Root {}
    console.log(await start(Root));
    @Module({ imports: [InventoryArea], providers: [Store, { provide: StockPort, useClass: Inventory }], exports: [StockPort] })
    class OrdersAdaptersWithStore {}
    @Module({ imports: [OrdersAdaptersWithStore], providers: [Orders], exports: [Orders] })
    class OrdersArea2 {}
    @Module({ imports: [OrdersArea2, InventoryArea] })
    class Root2 {}
    Store.built = 0;
    const ctx = await start(Root2);
    if (typeof ctx !== 'string') {
      console.log('with Store listed again: started; orders.stock === the exported Inventory:', ctx.get<Orders>(Orders).stock === ctx.get<Inventory>(Inventory), '| Store instances built:', Store.built);
      await ctx.close();
    }
  }

  title('W8', 'a Symbol token with @Inject, and a global wiring module');
  {
    const STOCK = Symbol('STOCK');
    interface StockShape {
      take(sku: string, qty: number): void;
    }
    @Injectable()
    class OrdersBySymbol {
      constructor(@Inject(STOCK) readonly stock: StockShape) {}
    }
    @Module({ providers: [OrdersBySymbol], exports: [OrdersBySymbol] })
    class OrdersArea {}
    @Global()
    @Module({ imports: [InventoryArea], providers: [{ provide: STOCK, useExisting: Inventory }], exports: [STOCK] })
    class Wiring {}
    @Module({ imports: [Wiring, OrdersArea] })
    class Root {}
    const ctx = await start(Root);
    if (typeof ctx === 'string') console.log(ctx);
    else {
      console.log('started; the symbol resolves to the exported Inventory:', ctx.get<OrdersBySymbol>(OrdersBySymbol).stock === ctx.get<Inventory>(Inventory));
      await ctx.close();
    }
  }

  title('W9', 'a provider object binds a class that does not have the port\'s method');
  {
    @Injectable()
    class Unrelated {
      ping(): string {
        return 'pong';
      }
    }
    @Module({ providers: [Unrelated, { provide: StockPort, useExisting: Unrelated }], exports: [StockPort] })
    class OrdersAdapters {}
    @Module({ imports: [OrdersAdapters], providers: [Orders], exports: [Orders] })
    class OrdersArea {}
    const ctx = await start(OrdersArea);
    if (typeof ctx !== 'string') {
      try {
        ctx.get<Orders>(Orders).stock.take('pen', 1);
      } catch (error) {
        console.log('started; first call ->', `${(error as Error).name}: ${(error as Error).message}`);
      }
      await ctx.close();
    }
  }

  title('W10', 'two areas whose services call each other, each through its own port');
  {
    abstract class OrderLookup {
      abstract isOpen(id: number): boolean;
    }
    @Injectable()
    class InventoryB {
      constructor(readonly orders: OrderLookup) {}
      take(): void {}
    }
    @Injectable()
    class OrdersB {
      constructor(readonly stock: StockPort) {}
      isOpen(): boolean {
        return true;
      }
    }
    @Module({ providers: [OrdersB, InventoryB, bindPort(StockPort, InventoryB), bindPort(OrderLookup, OrdersB)] })
    class Root {}
    console.log(await start(Root));
  }
}
main().catch((e) => { console.error(e); process.exit(1); });
