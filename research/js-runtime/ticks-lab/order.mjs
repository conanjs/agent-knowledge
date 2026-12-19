import { nextTick } from 'node:process';
const r = [];
setTimeout(() => r.push('timeout0'), 0);
setImmediate(() => r.push('immediate'));
Promise.resolve().then(() => r.push('promise'));
queueMicrotask(() => r.push('queueMicrotask'));
nextTick(() => r.push('nextTick'));
r.push('sync');
setTimeout(() => console.log(`${'J. ESM main module'.padEnd(34)} ${r.join(' > ')}`), 20);
