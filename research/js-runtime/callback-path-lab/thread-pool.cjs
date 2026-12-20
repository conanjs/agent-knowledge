// libuv's thread pool: 6 CPU-heavy jobs on 4 threads, while the main thread stays free.
const crypto = require('node:crypto');
const t0 = Date.now();
let ticks = 0;
const iv = setInterval(() => { ticks++; }, 10);          // runs on the main thread
let left = 6;
for (let i = 1; i <= 6; i++) {
  crypto.pbkdf2('secret', 'salt', 2_000_000, 64, 'sha512', () => {
    console.log(`job ${i} done at ${Date.now() - t0} ms`);
    if (--left === 0) {
      clearInterval(iv);
      console.log(`main thread ran its 10 ms interval ${ticks} times meanwhile`);
      const t1 = Date.now();
      crypto.pbkdf2Sync('secret', 'salt', 2_000_000, 64, 'sha512');
      console.log(`one job done synchronously on the main thread: ${Date.now() - t1} ms (the loop is blocked for that long)`);
    }
  });
}
console.log(`UV_THREADPOOL_SIZE=${process.env.UV_THREADPOOL_SIZE || '(default 4)'}; 6 jobs queued at ${Date.now() - t0} ms`);
