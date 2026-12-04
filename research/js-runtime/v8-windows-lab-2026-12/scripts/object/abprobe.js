// abprobe.js: does the heap figure count ArrayBuffer contents? Run with --expose-gc.
const used = () => (globalThis.performance?.memory ? performance.memory.usedJSHeapSize : process.memoryUsage().heapUsed);
gc(); gc(); let b = used(); const big = new ArrayBuffer(100_000_000); new Uint8Array(big).fill(1); gc(); gc();
console.log('ArrayBuffer(100,000,000): heap figure grew by', ((used() - b) / 1e6).toFixed(1), 'MB');
