import { PerformanceObserver, constants } from 'node:perf_hooks';

const kinds = { [constants.NODE_PERFORMANCE_GC_MAJOR]: 'major', [constants.NODE_PERFORMANCE_GC_MINOR]: 'minor',
  [constants.NODE_PERFORMANCE_GC_INCREMENTAL]: 'incremental', [constants.NODE_PERFORMANCE_GC_WEAKCB]: 'weakcb' };
new PerformanceObserver((list) => {
  for (const e of list.getEntries()) {
    if (e.duration >= 5) console.log(`gc ${kinds[e.detail.kind] ?? e.detail.kind} ${e.duration.toFixed(1)} ms at ${e.startTime.toFixed(0)}`);
  }
}).observe({ entryTypes: ['gc'] });

// demo: keep ~2.5 million small objects, then force a full collection (run with --expose-gc)
const keep = []; for (let i = 0; i < 2.5e6; i++) keep.push({ i });
setTimeout(() => globalThis.gc?.(), 10);
