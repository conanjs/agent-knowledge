import v8 from 'node:v8';
const h = v8.getHeapStatistics();
console.log(`flags: ${process.execArgv.join(' ') || '(none)'}  heap_size_limit ${Math.round(h.heap_size_limit / 2 ** 20)} MiB`);
