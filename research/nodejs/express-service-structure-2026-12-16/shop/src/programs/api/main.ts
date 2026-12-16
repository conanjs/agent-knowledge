import { createServer } from 'node:http';
import { createInventory } from '../../inventory/inventory.ts';
import { createOrders } from '../../orders/orders.ts';
import { createPayments } from '../../payments/payments.ts';
import { ConfigError } from '../../platform/config/env.ts';
import { openPool } from '../../platform/db/db.ts';
import { record } from '../../platform/outbox/outbox.ts';
import { createHub } from '../../platform/ws/hub.ts';
import { createApp } from './app.ts';
import { loadApiConfig } from './config.ts';

// Composition root of the api program: the only file that reads process.env and the only one
// that knows every business area.
function loadOrExit() {
  try {
    return loadApiConfig(process.env);
  } catch (err) {
    if (!(err instanceof ConfigError)) throw err;
    console.error(`api: ${err.message}`);
    process.exit(1); // before any port or connection is opened
  }
}

async function main(): Promise<void> {
  const config = loadOrExit();
  console.log(JSON.stringify({ msg: 'configuration loaded', config }));

  const pool = openPool(config.database.URL.reveal(), { max: config.database.POOL_MAX });
  const hub = createHub({ maxBufferedBytes: config.ws.MAX_BUFFERED_BYTES });
  const inventory = createInventory({ pool });
  const payments = createPayments(config.payments);
  const orders = createOrders({ pool, stock: inventory, payments, events: { record }, live: hub });

  const app = createApp({
    orders,
    ordersConfig: config.orders,
    db: pool,
    maxBodyBytes: config.http.MAX_BODY_BYTES,
    log: (err) => console.error(JSON.stringify({ msg: 'request failed', error: String(err) })),
  });
  const server = createServer(app);
  hub.attach(server, '/ws');
  server.listen(config.http.PORT, config.http.HOST, () => console.log(`api listening on ${config.http.HOST}:${config.http.PORT}`));

  let stopping = false;
  async function shutdown(reason: string): Promise<void> {
    if (stopping) return;
    stopping = true;
    console.log(`api stopping (${reason})`);
    const force = setTimeout(() => process.exit(1), config.http.SHUTDOWN_TIMEOUT_MS);
    const closed = new Promise<void>((resolve) => server.close(() => resolve())); // no new connections
    // A connection whose request was in flight stays open as keep-alive after its response: sweep it.
    const sweep = setInterval(() => server.closeIdleConnections(), 100);
    await hub.shutdown(); // WebSocket connections: 1001, or server.close never finishes
    await closed; // every HTTP request is answered and every connection is gone
    clearInterval(sweep);
    await pool.end();
    clearTimeout(force);
    console.log('api stopped');
    if (process.connected) process.disconnect(); // an open IPC channel would keep the process alive
  }
  process.on('SIGTERM', () => void shutdown('SIGTERM'));
  process.on('SIGINT', () => void shutdown('SIGINT'));
  // Windows cannot deliver SIGTERM to another process's handler; the lab asks over the IPC channel.
  process.on('message', (m) => m === 'shutdown' && void shutdown('message'));
}

await main();
