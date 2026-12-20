// When is a rejection "unhandled"? What happens to the queues when a callback throws?
const out = []; const log = (s) => out.push(s);
process.on('unhandledRejection', (e) => log(`  unhandledRejection event: ${e.message}`));
process.on('rejectionHandled', () => log('  rejectionHandled event (a handler was added late)'));
process.on('uncaughtException', (e) => log(`  uncaughtException event: ${e.message}`));

const p1 = Promise.reject(new Error('p1, handler added in the same synchronous code'));  p1.catch(() => {});
const p2 = Promise.reject(new Error('p2, handler added in a nextTick'));                  process.nextTick(() => p2.catch(() => {}));
const p3 = Promise.reject(new Error('p3, handler added in a later microtask'));           queueMicrotask(() => queueMicrotask(() => p3.catch(() => {})));
const p4 = Promise.reject(new Error('p4, handler added in a setImmediate'));              setImmediate(() => p4.catch(() => {}));
const p5 = Promise.reject(new Error('p5, handler added in a setTimeout'));                setTimeout(() => p5.catch(() => {}), 5);

setTimeout(() => {
  log('--- a next-tick that throws, with two more next-ticks and a promise behind it');
  process.nextTick(() => { log('  tick1 runs, then throws'); throw new Error('thrown by tick1'); });
  process.nextTick(() => log('  tick2'));
  Promise.resolve().then(() => log('  promise'));
  setImmediate(() => log('  immediate (check phase)'));
  setTimeout(() => {
    log('--- a promise callback that throws, with one more promise callback behind it');
    Promise.resolve().then(() => { log('  promiseA runs, then throws'); throw new Error('thrown by promiseA'); });
    Promise.resolve().then(() => log('  promiseB'));
    setTimeout(() => console.log(['--- five rejected promises, by when their handler was added', ...out].join('\n')), 20);
  }, 20);
}, 30);
