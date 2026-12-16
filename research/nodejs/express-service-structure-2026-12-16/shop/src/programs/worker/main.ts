import { BadEvent, createInventory } from '../../inventory/inventory.ts';
import { ConfigError } from '../../platform/config/env.ts';
import { openPool } from '../../platform/db/db.ts';
import { relayOnce } from '../../platform/outbox/outbox.ts';
import { connectRedis, consumeGroup, streamPublisher } from '../../platform/redis/bus.ts';
import { loadWorkerConfig } from './config.ts';

// Composition root of the worker program: the outbox relay, the event consumer, a scheduled job.
// It shares the business areas with the api program and composes only what these roles need.
function loadOrExit() {
  try {
    return loadWorkerConfig(process.env);
  } catch (err) {
    if (!(err instanceof ConfigError)) throw err;
    console.error(`worker: ${err.message}`);
    process.exit(1); // before any port or connection is opened
  }
}

async function main(): Promise<void> {
  const config = loadOrExit();
  const { worker } = config;
  const crash = process.env.LAB_CRASH; // lab only: die at a marked line
  const pool = openPool(config.database.URL.reveal(), { max: config.database.POOL_MAX });
  const redis = await connectRedis(config.redis.URL);
  const inventory = createInventory({ pool });
  const stop = new AbortController();
  const timers: NodeJS.Timeout[] = [];
  const running: Promise<void>[] = [];
  console.log(`worker ${worker.NAME} started: roles=${worker.ROLES.join(',')}`);

  if (worker.ROLES.includes('relay')) {
    const publish = streamPublisher(redis);
    const tick = async () => {
      const sent = await relayOnce(pool, publish, {
        afterPublish: () => {
          if (crash === 'relay-after-publish') {
            console.log('relay: published, dying before the row is marked');
            process.exit(137);
          }
        },
      });
      if (sent > 0) console.log(`relay: sent ${sent}`);
    };
    timers.push(setInterval(() => void tick().catch((e) => console.error('relay:', String(e))), worker.RELAY_INTERVAL_MS));
  }

  if (worker.ROLES.includes('consumer')) {
    const reader = redis.duplicate(); // a blocking read needs its own connection
    await reader.connect();
    running.push(
      consumeGroup(
        reader,
        { stream: 'orders.placed', group: 'inventory', consumer: worker.NAME, blockMs: config.redis.BLOCK_MS, signal: stop.signal },
        async (d) => {
          try {
            const { applied } = await inventory.handleOrderPlaced(d.payload);
            console.log(`consumer: ${d.eventId.slice(0, 8)} redelivered=${d.redelivered} applied=${applied}`);
          } catch (err) {
            if (!(err instanceof BadEvent)) throw err; // unacknowledged: it comes back
            console.log(`consumer: dropped a bad event (${err.message})`);
          }
        },
        {
          beforeAck: () => {
            if (crash === 'consumer-before-ack') {
              console.log('consumer: committed, dying before the acknowledgement');
              process.exit(137);
            }
          },
        },
      ).finally(() => reader.destroy()),
    );
  }

  if (worker.ROLES.includes('jobs')) {
    const job = async () => console.log(`job: low stock = [${(await inventory.lowStock(worker.LOW_STOCK)).join(', ')}]`);
    timers.push(setInterval(() => void job().catch((e) => console.error('job:', String(e))), worker.JOB_INTERVAL_MS));
  }

  let stopping = false;
  async function shutdown(reason: string): Promise<void> {
    if (stopping) return;
    stopping = true;
    console.log(`worker stopping (${reason})`);
    timers.forEach(clearInterval);
    stop.abort();
    await Promise.allSettled(running);
    redis.destroy();
    await pool.end();
    console.log('worker stopped');
    if (process.connected) process.disconnect(); // an open IPC channel would keep the process alive
    process.exitCode = 0;
  }
  process.on('SIGTERM', () => void shutdown('SIGTERM'));
  process.on('SIGINT', () => void shutdown('SIGINT'));
  process.on('message', (m) => m === 'shutdown' && void shutdown('message'));
}

await main();
