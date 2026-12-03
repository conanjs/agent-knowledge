import { createHook } from 'node:async_hooks';
async function work(n) { for (let i = 0; i < n; i++) await Promise.resolve(i); }
async function count(opts) {
  let inits = 0;
  const h = createHook({ init() { inits++; }, ...opts });
  h.enable();
  await work(1000);
  h.disable();
  return inits;
}
console.log('init calls for 1000 awaits, default hook:', await count({}));
console.log('init calls for 1000 awaits, trackPromises: false:', await count({ trackPromises: false }));
