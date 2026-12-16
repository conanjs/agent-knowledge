// Lab helper with subcommands; the scenario scripts call it between the runs of the real programs.
import { createInventory } from '../src/inventory/inventory.ts';
import { cents, sku } from '../src/kernel/kernel.ts';
import { ORDERS_PLACED } from '../src/orders/events.ts';
import { createOrders } from '../src/orders/orders.ts';
import { PaymentDeclined } from '../src/payments/payments.ts';
import { openPool } from '../src/platform/db/db.ts';
import { record } from '../src/platform/outbox/outbox.ts';
import { connectRedis } from '../src/platform/redis/bus.ts';
import { TEST_DATABASE_URL, seed } from '../tests/support/test-db.ts';

const REDIS_URL = 'redis://127.0.0.1:56501';
const [command, ...args] = process.argv.slice(2);
const pool = openPool(TEST_DATABASE_URL);
const redis = await connectRedis(REDIS_URL);
const inventory = createInventory({ pool });
const one = async (q: string) => (await pool.query(q)).rows[0]?.n ?? 0;
const entries = async () => ((await redis.xRange(ORDERS_PLACED, '-', '+')) ?? []) as { id: string; message: Record<string, string> }[];
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function state(): Promise<string> {
  let pending = 0;
  try {
    pending = (await redis.xPending(ORDERS_PLACED, 'inventory')).pending;
  } catch {} // no stream or no group yet
  return [
    `orders=${await one('SELECT count(*)::int AS n FROM orders')}`,
    `outbox rows=${await one('SELECT count(*)::int AS n FROM outbox')} unsent=${await one('SELECT count(*)::int AS n FROM outbox WHERE sent_at IS NULL')}`,
    `stream entries=${await redis.xLen(ORDERS_PLACED)} pending=${pending}`,
    `pen: in_stock=${await one("SELECT in_stock AS n FROM products WHERE sku = 'pen'")} units_sold=${await one("SELECT units_sold AS n FROM sales WHERE sku = 'pen'")}`,
  ].join(' | ');
}
const ordersWith = (payments: { authorize(): Promise<{ token: string }> }) =>
  createOrders({ pool, stock: inventory, payments, events: { record }, live: { broadcast() {} } });
const accept = { authorize: async () => ({ token: 'tok' }) };
const decline = { authorize: async (): Promise<{ token: string }> => { throw new PaymentDeclined(); } };

switch (command) {
  case 'reset':
    await seed(pool);
    await redis.flushDb();
    console.log(`reset: ${await state()}`);
    break;
  case 'state':
    console.log(await state());
    break;
  case 'place':
    await ordersWith(accept).place({ sku: sku(args[0]!), qty: Number(args[1]), unitCents: cents(100) });
    console.log(`placed ${args[1]} x ${args[0]}: ${await state()}`);
    break;
  case 'stream':
    for (const e of await entries()) console.log(`${e.id}  event_id=${e.message.event_id}  payload=${e.message.payload}`);
    break;
  case 'consume-naive': {
    for (const e of await entries()) await inventory.handleOrderPlacedNaive(e.message.payload!);
    console.log(`naive consumer (no processed_events check) applied every stream entry: ${await state()}`);
    break;
  }
  case 'clear-sales':
    await pool.query('TRUNCATE sales, processed_events');
    console.log(`sales cleared: ${await state()}`);
    break;

  case 'dual-write': {
    // The alternative to the outbox: write the order, then publish (or the other way round).
    const publish = async (payload: string) => void (await redis.xAdd(ORDERS_PLACED, '*', { event_id: 'dual', payload }));
    await seed(pool);
    await redis.flushDb();
    try {
      await pool.inTx((tx) => tx.query("INSERT INTO orders (sku, qty, total_cents, payment_token) VALUES ('pen', 1, 100, 'tok')"));
      throw new Error('process died between the commit and the publish');
      await publish('{}');
    } catch (err) {
      console.log(`commit, then publish : ${(err as Error).message}`);
    }
    console.log(`  -> ${await state()}   (an order nobody was told about)`);
    await seed(pool);
    await redis.flushDb();
    try {
      await pool.inTx(async (tx) => {
        await tx.query("INSERT INTO orders (sku, qty, total_cents, payment_token) VALUES ('pen', 1, 100, 'tok')");
        await publish('{}');
        throw new Error('the transaction failed after the publish');
      });
    } catch (err) {
      console.log(`publish, then commit : ${(err as Error).message}`);
    }
    console.log(`  -> ${await state()}   (an event about an order that does not exist)`);
    break;
  }
  case 'outbox': {
    await seed(pool);
    await redis.flushDb();
    await ordersWith(decline).place({ sku: sku('pen'), qty: 3, unitCents: cents(100) }).catch((e) => console.log(`place(pen, 3), payment declined: ${e.message}`));
    console.log(`  -> ${await state()}`);
    await ordersWith(accept).place({ sku: sku('pen'), qty: 3, unitCents: cents(100) });
    console.log(`place(pen, 3), accepted\n  -> ${await state()}`);
    break;
  }
  case 'pubsub': {
    // Ten messages; the subscriber is away while messages 6 to 10 are published.
    await redis.flushDb();
    const got: string[] = [];
    const replies: number[] = [];
    let subscriber = redis.duplicate();
    await subscriber.connect();
    await subscriber.subscribe('orders.live', (m) => got.push(m));
    for (let i = 1; i <= 5; i++) replies.push(await redis.publish('orders.live', `m${i}`));
    await sleep(50);
    subscriber.destroy();
    await sleep(50);
    for (let i = 6; i <= 10; i++) replies.push(await redis.publish('orders.live', `m${i}`));
    subscriber = redis.duplicate();
    await subscriber.connect();
    await subscriber.subscribe('orders.live', (m) => got.push(m));
    await sleep(100);
    subscriber.destroy();
    console.log(`Pub/Sub : PUBLISH replies ${JSON.stringify(replies)}; subscriber received ${got.length} of 10: ${got.join(' ')}`);

    const seen: string[] = [];
    await redis.xGroupCreate('orders.demo', 'g', '0', { MKSTREAM: true });
    const read = async () => {
      const reply = (await redis.xReadGroup('g', 'c1', { key: 'orders.demo', id: '>' }, { COUNT: 100 })) as { messages: { id: string; message: Record<string, string> }[] }[] | null;
      for (const m of reply?.[0]?.messages ?? []) {
        seen.push(m.message.n!);
        await redis.xAck('orders.demo', 'g', m.id);
      }
    };
    for (let i = 1; i <= 5; i++) await redis.xAdd('orders.demo', '*', { n: `m${i}` });
    await read();
    for (let i = 6; i <= 10; i++) await redis.xAdd('orders.demo', '*', { n: `m${i}` }); // the consumer is away
    await read();
    console.log(`Stream + consumer group: consumer received ${seen.length} of 10: ${seen.join(' ')}; entries kept in the stream: ${await redis.xLen('orders.demo')}`);
    await redis.flushDb();
    break;
  }
  default:
    console.error(`unknown command ${command}`);
    process.exitCode = 2;
}
redis.destroy();
await pool.end();
