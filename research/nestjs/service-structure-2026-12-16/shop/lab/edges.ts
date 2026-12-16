// E1 to E5: WebSocket, the external API client, the worker. Needs PostgreSQL (the API program opens its pool).
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { WsAdapter } from '@nestjs/platform-ws';
import { WebSocket } from 'ws';
import { ApiModule } from '../src/api.module';
import { PaymentsModule, PaymentsService, paymentsSection } from '../src/areas/payments';
import { ProviderClient } from '../src/areas/payments/provider/provider.client';
import { OrdersFeed } from '../src/areas/orders/orders.feed';
import type { OrderEntity } from '../src/areas/orders/order.entity';
import { cents } from '../src/kernel';
import { SettingsModule, loadSettings } from '../src/platform/config';
import { HttpConfig } from '../src/platform/http';
import { FakeProvider, type FakeProviderOptions } from '../test/fakes/fake-provider';
import { DataSource } from 'typeorm';
import { migrate } from '../src/migrate';
import { migrations } from '../src/migrations';
import { DatabaseConfig, connectionOptions, databaseSection } from '../src/platform/database';
import { PORTS, errorLine, labVars, openDataSource, resetDatabase, title, versions } from './common';
import { Module } from '@nestjs/common';

const sleep = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));
const wsUrl = `ws://127.0.0.1:${PORTS.api}/ws/orders`;

/** The ws server the adapter created for the gateway (one per application here). */
function wsServer(app: NestExpressApplication): { clients: Set<WebSocket> } {
  const adapter = (app as unknown as { config: { getIoAdapter(): { wsServersRegistry: Map<number, { clients: Set<WebSocket> }[]> } } }).config.getIoAdapter();
  return [...adapter.wsServersRegistry.values()][0][0];
}

async function connect(): Promise<{ ws: WebSocket; received: number; closed: Promise<number> }> {
  const ws = new WebSocket(wsUrl);
  const client = { ws, received: 0, closed: new Promise<number>((resolve) => ws.once('close', (code) => resolve(code))) };
  ws.on('message', () => (client.received += 1));
  await new Promise<void>((resolve, reject) => ws.once('open', resolve).once('error', reject));
  return client;
}

async function startApi(adapter: (app: NestExpressApplication) => WsAdapter, vars = labVars): Promise<NestExpressApplication> {
  const app = await NestFactory.create<NestExpressApplication>(ApiModule.forRoot(vars), { logger: false });
  app.useWebSocketAdapter(adapter(app));
  const http = app.get(HttpConfig);
  await app.listen(http.port, http.host);
  return app;
}

function child(script: string, ...args: string[]): string {
  const r = spawnSync(process.execPath, [join(__dirname, script), ...args], { encoding: 'utf8', env: { ...process.env, NO_COLOR: '1' } });
  const lines = (r.stdout + r.stderr).trim().split('\n').map((l) => l.replace(/^\[Nest\] \d+ +- \S+ \S+ \S+ +/, '[Nest] '));
  return lines.map((l) => `  ${l.slice(0, 260)}`).join('\n') + `\n  [exit ${r.status}]`;
}

async function payments(options: FakeProviderOptions, vars: Record<string, string>): Promise<{ provider: FakeProvider; service: PaymentsService; client: ProviderClient; close(): Promise<void> }> {
  const provider = new FakeProvider(options);
  await provider.listen(PORTS.provider);
  @Module({ imports: [SettingsModule.forRoot(loadSettings({ ...labVars, ...vars }, [paymentsSection])), PaymentsModule] })
  class Root {}
  const ctx = await NestFactory.createApplicationContext(Root, { logger: false });
  return {
    provider,
    service: ctx.get(PaymentsService),
    client: ctx.get(ProviderClient, { strict: false }),
    close: async () => {
      await ctx.close();
      await provider.close();
    },
  };
}

async function main(): Promise<void> {
  await versions();
  await resetDatabase();
  const order = (id: number): OrderEntity => ({ id, sku: 'pen', qty: 1, totalCents: 150, paymentToken: 'tok' });

  // ------------------------------------------------------------------ E1
  title('E1', 'one client that stops reading, one that reads; 300 broadcasts of a 64 KiB text');
  const big = JSON.stringify({ event: 'lab.big', data: 'x'.repeat(64 * 1024) });
  for (const mode of ['unbounded send to every client', 'boundedBroadcast, limit 1 MiB per client'] as const) {
    const app = await startApi((a) => new WsAdapter(a), { ...labVars, ORDERS_WS_MAX_BUFFERED_BYTES: '1048576' });
    const fast = await connect();
    const slow = await connect();
    (slow.ws as unknown as { _socket: { pause(): void } })._socket.pause(); // the slow client stops reading
    const server = wsServer(app);
    const { boundedBroadcast } = await import('../src/platform/ws/index.js');
    let droppedAt = 0;
    let slowest = 0;
    for (let i = 1; i <= 300; i += 1) {
      const t0 = performance.now();
      if (mode.startsWith('unbounded')) for (const c of server.clients) c.send(big);
      else if (boundedBroadcast(server.clients, big, 1_048_576).dropped > 0 && droppedAt === 0) droppedAt = i;
      slowest = Math.max(slowest, performance.now() - t0);
      await sleep(1);
    }
    await sleep(300);
    const buffered = [...server.clients].map((c) => c.bufferedAmount).sort((a, b) => b - a);
    console.log(`${mode}:`);
    console.log(`  fast client received ${fast.received} of 300; slowest broadcast call ${slowest.toFixed(1)} ms`);
    console.log(`  bytes the server still holds for a client (largest first): ${buffered.join(', ') || 'none'}; open server-side sockets: ${[...server.clients].filter((c) => c.readyState === c.OPEN).length}`);
    if (droppedAt) console.log(`  the slow client was closed with code 1013 at broadcast ${droppedAt}`);
    fast.ws.terminate();
    slow.ws.terminate();
    await app.close();
  }

  // ------------------------------------------------------------------ E2
  title('E2', 'open WebSocket connections when app.close() is called');
  for (const [name, adapter] of [
    ['new WsAdapter(app) (gracefulShutdown defaults to false)', (a: NestExpressApplication) => new WsAdapter(a)],
    ['new WsAdapter(app, { gracefulShutdown: true, gracePeriod: 2000 })', (a: NestExpressApplication) => new WsAdapter(a, { gracefulShutdown: true, gracePeriod: 2000 })],
  ] as const) {
    const app = await startApi(adapter);
    const a = await connect();
    const b = await connect();
    app.get(OrdersFeed).publish(order(1));
    await sleep(100);
    const t0 = Date.now();
    await app.close();
    const closedIn = Date.now() - t0;
    const codes = await Promise.race([Promise.all([a.closed, b.closed]), sleep(1500).then(() => 'no close event within 1500 ms')]);
    console.log(`${name}:`);
    console.log(`  each client received ${a.received} message before the close; app.close() resolved after ${closedIn} ms; close codes seen by the clients: ${JSON.stringify(codes)}`);
    a.ws.terminate();
    b.ws.terminate();
  }

  // ------------------------------------------------------------------ E3
  title('E3', 'an area module with a gateway, started by a program that sets no WebSocket adapter');
  console.log('NestFactory.create(ApiModule) then app.init():');
  console.log(child('child-no-ws-adapter.js', 'application'));
  console.log('NestFactory.createApplicationContext(ApiModule):');
  console.log(child('child-no-ws-adapter.js', 'context'));

  // ------------------------------------------------------------------ E4
  title('E4', 'the external API client behind PaymentsService (fake provider on 127.0.0.1)');
  {
    const p = await payments({}, {});
    console.log('approved          ->', JSON.stringify(await p.service.authorize(cents(300), 'order-1')), `| provider calls ${p.provider.calls}, charges ${p.provider.charges.length}, key ${p.provider.charges[0].key}`);
    console.log('                     Authorization header the provider saw equals "Bearer " + PAYMENTS_API_KEY:', p.provider.authorizationHeaders[0] === `Bearer ${labVars.PAYMENTS_API_KEY}`);
    await p.close();
  }
  {
    const p = await payments({ declineOver: 1000 }, {});
    console.log('declined          ->', await p.service.authorize(cents(1050), 'order-2').then(JSON.stringify, errorLine), `| provider calls ${p.provider.calls} (a refusal is not retried)`);
    await p.close();
  }
  {
    const p = await payments({ delayMs: 300 }, { PAYMENTS_TIMEOUT_MS: '100', PAYMENTS_MAX_ATTEMPTS: '1' });
    const t0 = Date.now();
    console.log('provider answers after 300 ms, limit 100 ms ->', await p.service.authorize(cents(300), 'order-3').then(JSON.stringify, errorLine), `| returned after ${Date.now() - t0} ms`);
    await sleep(350);
    await p.close();
  }
  {
    const p = await payments({ loseFirstResponse: true }, { PAYMENTS_MAX_ATTEMPTS: '2' });
    console.log('first answer lost, retried with the same key ->', await p.service.authorize(cents(300), 'order-4').then(JSON.stringify, errorLine), `| provider calls ${p.provider.calls}, charges ${p.provider.charges.length}`);
    await p.close();
  }
  {
    const p = await payments({ loseFirstResponse: true }, {});
    const first = await p.client.charge(300, undefined);
    const second = await p.client.charge(300, undefined);
    console.log('first answer lost, retried without a key      ->', first.kind, 'then', second.kind, `| provider calls ${p.provider.calls}, charges ${p.provider.charges.length}`);
    await p.close();
  }
  {
    const p = await payments({ loseFirstResponse: true }, { PAYMENTS_MAX_ATTEMPTS: '1' });
    console.log('first answer lost, no retry                   ->', await p.service.authorize(cents(300), 'order-6').then(JSON.stringify, errorLine), `| provider calls ${p.provider.calls}, charges ${p.provider.charges.length}`);
    await p.close();
  }

  // ------------------------------------------------------------------ E6
  title('E6', 'one migration history against one history per area');
  {
    const vars = { ...labVars, DB_SCHEMA: 'e6' };
    const admin = await openDataSource();
    await admin.query('DROP SCHEMA IF EXISTS e6 CASCADE');
    await admin.query('CREATE SCHEMA e6');
    const cfg = loadSettings(vars, [databaseSection]).get(DatabaseConfig);
    const [inventoryFirst, ordersOnly] = [migrations.slice(0, 1), migrations.slice(1, 2)];
    const run = async (list: typeof migrations, table: string): Promise<string> => {
      const ds = await new DataSource({ ...connectionOptions(cfg), migrations: list, migrationsTableName: table }).initialize();
      try {
        return (await ds.runMigrations()).map((m) => m.name).join(', ') || 'nothing to apply';
      } catch (error) {
        return errorLine(error);
      } finally {
        await ds.destroy();
      }
    };
    console.log(`orders' own history run first (its table has a foreign key to stock) -> ${await run(ordersOnly, 'orders_migrations')}`);
    console.log(`inventory's own history, then orders' again                          -> ${await run(inventoryFirst, 'inventory_migrations')}; ${await run(ordersOnly, 'orders_migrations')}`);
    await admin.query('DROP SCHEMA e6 CASCADE');
    await admin.query('CREATE SCHEMA e6');
    console.log(`the one history (src/migrations/index.ts), empty schema               -> ${(await migrate(vars)).join(', ')}`);
    console.log(`the one history again                                                 -> ${(await migrate(vars)).join(', ') || 'nothing to apply'}`);
    await admin.query('DROP SCHEMA e6 CASCADE');
    await admin.destroy();
  }

  // ------------------------------------------------------------------ E5
  title('E5', 'what each program loads, and what close() leaves running');
  console.log(child('child-loaded.js', 'api'));
  console.log(child('child-loaded.js', 'worker'));
}
main().catch((e) => { console.error(e); process.exit(1); });
