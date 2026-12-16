// S5: messaging - dual write, transactional outbox, a relay that dies, an idempotent consumer, Pub/Sub against Streams.
import { join } from 'node:path';
import { PG_URL, REDIS_URL, SHOP, report, sleep, start } from './lib.mjs';

const r = report('s5-messaging', 'S5 Messaging: dual write, outbox and relay, duplicates, the idempotent consumer, Redis Pub/Sub and Streams');
const tool = (...args) => r.run(`node lab/tool.ts ${args.join(' ')}`, ['lab/tool.ts', ...args], { cwd: SHOP });
const workerEnv = (extra) => ({ DATABASE_URL: PG_URL, REDIS_URL, WORKER_RELAY_INTERVAL_MS: '100', ...extra });
async function worker(label, env, until) {
  r.log(`$ ${label}`);
  const w = start(join(SHOP, 'src/programs/worker/main.ts'), workerEnv(env));
  const code = until ? (await w.waitFor(until), await sleep(400), await w.stop()) : await w.exited;
  r.log(w.output.join('\n'));
  r.log(`[exit ${code}]`);
}

r.h('S5.1 dual write: the order in PostgreSQL and the event on the broker, as two separate writes');
tool('dual-write');

r.h('S5.2 transactional outbox: the event row is written in the transaction of the order');
tool('outbox');

r.h('S5.3 the relay dies after the publish and before the row is marked');
tool('reset');
tool('place', 'pen', '3');
await worker('WORKER_ROLES=relay LAB_CRASH=relay-after-publish node src/programs/worker/main.ts', { WORKER_ROLES: 'relay', LAB_CRASH: 'relay-after-publish' });
tool('state');
await worker('WORKER_ROLES=relay node src/programs/worker/main.ts   # the next relay', { WORKER_ROLES: 'relay' }, 'relay: sent');
tool('state');
tool('stream');

r.h('S5.4 two deliveries of one event: a consumer that just applies them, and the idempotent consumer');
tool('consume-naive');
tool('clear-sales');
await worker('WORKER_ROLES=consumer LAB_CRASH=consumer-before-ack node src/programs/worker/main.ts   # dies after its commit, before XACK', { WORKER_ROLES: 'consumer', LAB_CRASH: 'consumer-before-ack' });
tool('state');
r.sh('docker exec xsvc-redis redis-cli XPENDING orders.placed inventory', { filter: (t) => t.trim().split('\n').join(' | ') });
await worker('WORKER_ROLES=consumer node src/programs/worker/main.ts   # the consumer starts again', { WORKER_ROLES: 'consumer' }, 'redelivered=true');
tool('state');

r.h('S5.5 Redis Pub/Sub against a Stream with a consumer group: the reader is away for messages 6 to 10');
tool('pubsub');
r.done();
