// common.mjs: small helpers shared by the node/ lab scripts (Node.js only).
import { performance } from 'node:perf_hooks';

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export const r3 = (x) => (Number.isFinite(x) ? Math.round(x * 1000) / 1000 : x);

/** Reads --name=value from argv; returns the default when absent. Lists are comma-separated. */
export function arg(name, def) {
  const hit = process.argv.find((a) => a.startsWith(`--${name}=`));
  if (!hit) return def;
  const v = hit.slice(name.length + 3);
  if (Array.isArray(def)) return v.split(',').map(Number);
  if (typeof def === 'number') return Number(v);
  if (typeof def === 'boolean') return v !== 'false' && v !== '0';
  return v;
}

/** An ELDHistogram (nanoseconds) summarized in milliseconds. */
export function eldMs(h) {
  const ns = (x) => r3(x / 1e6);
  return {
    count: h.count, exceeds: h.exceeds,
    minMs: ns(h.min), p50Ms: ns(h.percentile(50)), p90Ms: ns(h.percentile(90)), p99Ms: ns(h.percentile(99)),
    maxMs: ns(h.max), meanMs: ns(h.mean), stddevMs: ns(h.stddev),
  };
}

/** Event-loop utilization and CPU time over a window: call start(), then stop() → { elu, activeMs, idleMs, cpuUserMs, cpuSystemMs, wallMs }. */
export function window() {
  const e0 = performance.eventLoopUtilization(); const c0 = process.cpuUsage(); const t0 = performance.now();
  return {
    stop() {
      const e = performance.eventLoopUtilization(e0); const c = process.cpuUsage(c0);
      return { wallMs: r3(performance.now() - t0), elu: r3(e.utilization), activeMs: r3(e.active), idleMs: r3(e.idle),
        cpuUserMs: r3(c.user / 1000), cpuSystemMs: r3(c.system / 1000) };
    },
  };
}
