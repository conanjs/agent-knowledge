import { PerformanceObserver, constants } from 'node:perf_hooks';
import v8 from 'node:v8';
console.log(`node ${process.version}, V8 ${process.versions.v8}, ${process.arch}; flags: ${process.execArgv.join(' ') || '(none)'}`);
const counts = { minor: 0, major: 0 };
new PerformanceObserver((list) => {
  for (const e of list.getEntries()) {
    if (e.detail.kind === constants.NODE_PERFORMANCE_GC_MINOR) counts.minor++;
    if (e.detail.kind === constants.NODE_PERFORMANCE_GC_MAJOR) counts.major++;
  }
}).observe({ entryTypes: ['gc'] });

const input = Array.from({ length: 1000 }, (_, i) => i);
let sink = 0;
function withTemporaries() {             // a new 1000-element array on every call
  for (let r = 0; r < 20_000; r++) { const doubled = input.map((x) => x * 2); sink += doubled[r % 1000]; }
}
const scratch = new Array(1000).fill(0);
function reusingBuffer() {               // writes into one array allocated once
  for (let r = 0; r < 20_000; r++) { for (let i = 0; i < 1000; i++) scratch[i] = input[i] * 2; sink += scratch[r % 1000]; }
}
const recent = [];
function slidingWindow() {               // each new array stays alive for the next 2,000 calls
  for (let r = 0; r < 20_000; r++) { recent.push(input.map((x) => x * 2)); if (recent.length > 2000) recent.shift(); }
}
const mode = process.argv[2];
({ temporaries: withTemporaries, reuse: reusingBuffer, window: slidingWindow })[mode]();
const newSpace = v8.getHeapSpaceStatistics().find((x) => x.space_name === 'new_space').space_size / 2 ** 20;
setTimeout(() => console.log(`${mode.padEnd(11)} minor GCs: ${counts.minor}, major GCs: ${counts.major}, new_space size at the end: ${newSpace.toFixed(0)} MiB`), 200);
