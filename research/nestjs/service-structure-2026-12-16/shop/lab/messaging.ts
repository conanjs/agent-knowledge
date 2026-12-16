// M1 to M7: dual write, outbox and relay, duplicates, idempotent consumer, Redis Pub/Sub against Streams.
// Needs PostgreSQL and Redis.
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import type { LoggerService } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { Redis } from 'ioredis';
import { ApiModule } from '../src/api.module';
import { OrderPlacedHandler } from '../src/areas/inventory';
import { OrdersService } from '../src/areas/orders';
import { parseSku } from '../src/kernel';
import { inTransaction } from '../src/platform/database';
import { OutboxRelay } from '../src/platform/outbox';
import { RedisStreamPublisher } from '../src/platform/redis';
import { WorkerModule } from '../src/worker.module';
import { FakeProvider } from '../test/fakes/fake-provider';
import { PORTS, errorLine, labVars, openDataSource, resetDatabase, title, versions } from './common';

const STREAM = 'shop.events';
const sleep = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));

function child(script: string): string {
  const r = spawnSync(process.execPath, [join(__dirname, script)], { encoding: 'utf8', env: { ...process.env, NO_COLOR: '1' } });
  return (r.stdout + r.stderr).trim().split('\n').map((l) => `  ${l}`).join('\n') + `\n  [exit ${r.status}]`;
}

/** Prints only the lines of the two worker parts, without timestamps and process ids. */
const workerLog: LoggerService = {
  log: (message: string, context?: string) => {
    if (context === 'InventoryConsumer' || context === 'OutboxRelayLoop') console.log(`  [${context}] ${message.replace(/[0-9a-f]{8}-[0-9a-f-]{27}/, '<event id>').replace(/entry \S+/, 'entry <id>')}`);
  },
  error: (message: string, ...rest: unknown[]) => console.log(`  ERROR ${message} ${rest.join(' ')}`),
  warn: () => {},
};

async function main(): Promise<void> {
  await versions();
  await resetDatabase();
  const redis = new Redis(labVars.REDIS_URL);
  await redis.flushall();
  const ds = await openDataSource();
  const count = async (sql: string): Promise<number> => (await ds.query(sql))[0].n as number;
  const orders = (): Promise<number> => count(`SELECT count(*)::int AS n FROM orders`);
  const unsent = (): Promise<number> => count(`SELECT count(*)::int AS n FROM outbox WHERE sent_at IS NULL`);
  const outboxRows = (): Promise<number> => count(`SELECT count(*)::int AS n FROM outbox`);
  const units = async (): Promise<string> => JSON.stringify(await ds.query(`SELECT sku, units FROM units_sold ORDER BY sku`));
  const event = { eventId: '00000000-0000-4000-8000-000000000001', type: 'orders.order-placed.v1', data: { orderId: 1, sku: 'pen', qty: 2 } };

  // ------------------------------------------------------------------ M1
  title('M1', 'dual write, publish inside the use case: the transaction rolls back after the publish');
  const publisher = new RedisStreamPublisher({ url: labVars.REDIS_URL, stream: STREAM });
  const m1 = await inTransaction(ds, async (tx) => {
    await tx.query(`INSERT INTO orders (sku, qty, total_cents) VALUES ('pen', 2, 300)`);
    await publisher.publish(event);
    throw new Error('the payment was declined'); // a later step of the same use case fails
  }).then(() => 'committed', errorLine);
  console.log(`use case -> ${m1}`);
  console.log(`orders in the database: ${await orders()}; entries in the stream: ${await redis.xlen(STREAM)} (an event for an order that does not exist)`);
  await redis.del(STREAM);
  await publisher.onApplicationShutdown();

  // ------------------------------------------------------------------ M2
  title('M2', 'dual write, publish after the commit: the broker cannot be reached');
  const deaf = new RedisStreamPublisher({ url: `redis://127.0.0.1:56552`, stream: STREAM }); // nothing listens on 56552
  (deaf as unknown as { redis: Redis }).redis.on('error', () => {});
  await inTransaction(ds, (tx) => tx.query(`INSERT INTO orders (sku, qty, total_cents) VALUES ('pen', 2, 300)`));
  const m2 = await deaf.publish(event).then(() => 'published', errorLine);
  console.log(`commit -> ok; publish -> ${m2}`);
  console.log(`orders in the database: ${await orders()}; entries in the stream: ${await redis.xlen(STREAM)}; rows that remember the unsent event: ${await outboxRows()}`);
  (deaf as unknown as { redis: Redis }).redis.disconnect();
  await resetDatabase();

  // ------------------------------------------------------------------ M3
  title('M3', 'outbox: the event row is written in the transaction of the order; the relay sends it later');
  const provider = new FakeProvider({ declineOver: 1000 });
  await provider.listen(PORTS.provider);
  const api = await NestFactory.createApplicationContext(ApiModule.forRoot(labVars), { logger: false });
  const place = (qty: number): Promise<string> => api.get(OrdersService).place({ sku: parseSku('pen'), qty }).then((o) => `order ${o.id}`, errorLine);
  console.log(`place 2 pens  -> ${await place(2)} | orders=${await orders()} outbox rows=${await outboxRows()} unsent=${await unsent()} stream=${await redis.xlen(STREAM)}`);
  console.log(`place 7 pens  -> ${await place(7)} | orders=${await orders()} outbox rows=${await outboxRows()} unsent=${await unsent()} stream=${await redis.xlen(STREAM)}`);
  console.log(`the API program has an OutboxRelay provider: ${(() => { try { api.get(OutboxRelay, { strict: false }); return true; } catch { return false; } })()}`);
  const worker = await NestFactory.createApplicationContext(WorkerModule.forRoot(labVars, { relayLoop: false, consumer: false }), { logger: false });
  const relay = worker.get(OutboxRelay, { strict: false });
  console.log('docker pause nsvc-redis (the broker stops answering)');
  spawnSync('docker', ['pause', 'nsvc-redis']);
  const pendingRelay = relay.relayOnce().then((n) => `relayed ${n}`, errorLine);
  const stalled = await Promise.race([pendingRelay, sleep(1500).then(() => 'still waiting after 1500 ms')]);
  console.log(`relayOnce()   -> ${stalled} | unsent=${await unsent()}`);
  spawnSync('docker', ['unpause', 'nsvc-redis']);
  console.log('docker unpause nsvc-redis');
  console.log(`the same call -> ${await pendingRelay} | unsent=${await unsent()} stream=${await redis.xlen(STREAM)}`);

  // ------------------------------------------------------------------ M4
  title('M4', 'the relay dies between the publish and the UPDATE that marks the row');
  await redis.del(STREAM);
  await ds.query(`UPDATE outbox SET sent_at = NULL`);
  console.log(`before: unsent=${await unsent()} stream=${await redis.xlen(STREAM)}`);
  console.log(child('child-relay-crash.js'));
  console.log(`after the crash: unsent=${await unsent()} stream=${await redis.xlen(STREAM)}`);
  console.log(`next relayOnce() -> relayed ${await relay.relayOnce()} | unsent=${await unsent()} stream=${await redis.xlen(STREAM)}`);
  const entries = await redis.xrange(STREAM, '-', '+');
  const ids = entries.map(([, f]) => f[1]);
  console.log(`the ${entries.length} stream entries carry ${new Set(ids).size} distinct event id(s)`);

  // ------------------------------------------------------------------ M5
  title('M5', 'the two entries of M4 (one event, delivered twice) given to two consumers');
  const handler = worker.get(OrderPlacedHandler, { strict: false });
  const messages = entries.map(([, f]) => ({ eventId: f[1], type: f[3], data: JSON.parse(f[5]) as unknown }));
  for (const m of messages) await handler.handleNaively(m);
  console.log(`naive consumer (adds on every delivery)      -> units_sold ${await units()}`);
  await ds.query(`TRUNCATE units_sold, processed_events`);
  const applied: boolean[] = [];
  for (const m of messages) applied.push((await handler.handle(m)).applied);
  console.log(`idempotent consumer (event id + effect, one transaction) -> applied ${JSON.stringify(applied)}; units_sold ${await units()}`);
  console.log(`a message that is not an order-placed event -> ${await handler.handle({ eventId: 'x', type: 'other', data: {} }).then(() => 'accepted', (e) => (e as Error).name)}`);
  await worker.close();

  // ------------------------------------------------------------------ M6
  title('M6', 'the consumer dies after its transaction committed and before XACK');
  await redis.del(STREAM);
  await ds.query(`TRUNCATE units_sold, processed_events`);
  await redis.xadd(STREAM, '*', 'eventId', event.eventId, 'type', event.type, 'data', JSON.stringify(event.data));
  console.log(child('child-consumer-crash.js'));
  const pending = (await redis.xpending(STREAM, 'inventory')) as [number, string, string, [string, string][]];
  console.log(`XPENDING shop.events inventory -> ${pending[0]} pending, owned by ${JSON.stringify(pending[3])}; units_sold ${await units()}`);
  console.log('the worker starts again under the same consumer name:');
  const worker2 = await NestFactory.createApplicationContext(WorkerModule.forRoot(labVars), { logger: workerLog });
  await sleep(700);
  await worker2.close();
  console.log(`XPENDING -> ${((await redis.xpending(STREAM, 'inventory')) as [number])[0]} pending; units_sold ${await units()}`);

  // ------------------------------------------------------------------ M7
  title('M7', 'Redis Pub/Sub against a Redis Stream, when the receiver is not connected at publish time');
  const sub = new Redis(labVars.REDIS_URL);
  const got: string[] = [];
  console.log(`PUBLISH shop.pubsub first  -> delivered to ${await redis.publish('shop.pubsub', 'first')} subscriber(s) (none is connected)`);
  await sub.subscribe('shop.pubsub');
  sub.on('message', (_channel, message: string) => got.push(message));
  console.log(`PUBLISH shop.pubsub second -> delivered to ${await redis.publish('shop.pubsub', 'second')} subscriber(s)`);
  await sleep(100);
  console.log(`the subscriber received: ${JSON.stringify(got)}`);
  sub.disconnect();
  await redis.del('shop.m7');
  await redis.xadd('shop.m7', '*', 'n', 'first');
  await redis.xadd('shop.m7', '*', 'n', 'second');
  await redis.xgroup('CREATE', 'shop.m7', 'inventory', '0');
  await redis.xgroup('CREATE', 'shop.m7', 'billing', '0');
  const read = async (group: string, consumer: string, n: number): Promise<string[]> => {
    const reply = (await redis.xreadgroup('GROUP', group, consumer, 'COUNT', n, 'STREAMS', 'shop.m7', '>')) as [string, [string, string[]][]][] | null;
    return (reply?.[0]?.[1] ?? []).map(([, f]) => f[1]);
  };
  console.log(`XADD first, XADD second, then two groups are created at id 0`);
  console.log(`group inventory, consumer a reads 1 -> ${JSON.stringify(await read('inventory', 'a', 1))}; consumer b reads 1 -> ${JSON.stringify(await read('inventory', 'b', 1))}; consumer a reads again -> ${JSON.stringify(await read('inventory', 'a', 1))}`);
  console.log(`group billing, consumer x reads 10 -> ${JSON.stringify(await read('billing', 'x', 10))}`);

  await api.close();
  await provider.close();
  await ds.destroy();
  redis.disconnect();
}
main().catch((e) => { console.error(e); process.exit(1); });
