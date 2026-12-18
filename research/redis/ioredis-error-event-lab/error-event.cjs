// Usage: node error-event.cjs <path to a node_modules that has ioredis>
// Connects to a closed port so every attempt fails, once without and once with an 'error' listener.
const path = require('path');
const Redis = require(path.join(process.argv[2], 'ioredis'));
const { EventEmitter } = require('events');

const captured = [];
const original = console.error;
console.error = (...args) => captured.push(args.map(String).join(' ').split('\n')[0]);

const run = (withListener) =>
  new Promise((resolve) => {
    const client = new Redis({ host: '127.0.0.1', port: 1, retryStrategy: () => null, lazyConnect: false });
    const logged = [];
    if (withListener) client.on('error', (e) => logged.push(`listener got: ${e.code ?? e.message}`));
    client.on('end', () => resolve({ withListener, logged }));
  });

(async () => {
  const a = await run(false);
  const fromConsoleA = captured.splice(0);
  const b = await run(true);
  const fromConsoleB = captured.splice(0);
  console.error = original;

  let plain;
  try { new EventEmitter().emit('error', new Error('boom')); plain = 'no throw'; }
  catch (e) { plain = `throws: ${e.message}`; }

  console.log(JSON.stringify({
    ioredis: require(path.join(process.argv[2], 'ioredis/package.json')).version,
    node: process.version,
    noListener: { consoleError: fromConsoleA, processAlive: true },
    withListener: { consoleError: fromConsoleB, logged: b.logged },
    plainEventEmitterWithoutListener: plain,
    emptyEnv: { nullish: Number('' ?? '6379'), or: Number('' || '6379') },
  }, null, 2));
})();
