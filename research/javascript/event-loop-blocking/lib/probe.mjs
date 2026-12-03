// probe.mjs: a portable event-loop lag probe for Node.js, Bun, Deno and browser pages (ES module, no imports).
// Lab helper of knowledge/js-runtime/event-loop-blocking/.
//
// The heartbeat re-arms a timer every `intervalMs`. The time between two consecutive callbacks is the "gap": when nothing
// else runs, the gap is the interval plus the runtime's timer slack; when the thread is busy (or the timer is throttled),
// the gap grows by the time the heartbeat had to wait. A gap of 105 ms with a 1 ms interval means the thread did not get
// back to its timers for about 104 ms.
//
// Browsers clamp nested timers to at least 4 ms after five levels of nesting (HTML timer rules), so in a page the gap
// floor is about 4 ms, not 1 ms. That changes the floor, not the size of a long gap.

export const now = () => performance.now();

/** Spins the calling thread for `ms` milliseconds; returns the iteration count so the loop cannot be removed. */
export function busyWait(ms) {
  const end = performance.now() + ms;
  let n = 0;
  while (performance.now() < end) n++;
  return n;
}

/** p in 0..100, over an ascending numeric array (nearest-rank method). */
export function percentile(sorted, p) {
  if (!sorted.length) return NaN;
  const i = Math.ceil((p / 100) * sorted.length) - 1;
  return sorted[Math.min(sorted.length - 1, Math.max(0, i))];
}

const r2 = (x) => (Number.isFinite(x) ? Math.round(x * 100) / 100 : x);

/** Summarizes heartbeat gaps (ms). `spans` lists every gap at or above `longGapMs`, with its start time relative to the probe start. */
export function summarizeGaps(gaps, spans, intervalMs, wallMs) {
  const s = Float64Array.from(gaps).sort();
  const over = (ms) => gaps.reduce((n, g) => n + (g >= ms ? 1 : 0), 0);
  const excess = gaps.reduce((t, g) => t + Math.max(0, g - intervalMs), 0);
  return {
    intervalMs, wallMs: r2(wallMs), ticks: gaps.length,
    gapP50: r2(percentile(s, 50)), gapP90: r2(percentile(s, 90)), gapP99: r2(percentile(s, 99)), gapMax: r2(s[s.length - 1] ?? NaN),
    gapsOver16: over(16), gapsOver50: over(50), gapsOver100: over(100),
    excessMs: r2(excess), // sum over all gaps of (gap - interval): time the heartbeat spent waiting beyond its interval
    longSpans: spans,
  };
}

/**
 * Starts a heartbeat. Returns { stop() → summary, mark(label) }.
 * mark(label) records the probe-relative time of an event (for lining up gaps with what the script did).
 */
export function startHeartbeat({ intervalMs = 1, longGapMs = 50, keepSpans = 200 } = {}) {
  const gaps = []; const spans = []; const marks = [];
  const t0 = performance.now(); let last = t0; let timer = null; let running = true;
  const tick = () => {
    const t = performance.now(); const gap = t - last;
    gaps.push(gap);
    if (gap >= longGapMs && spans.length < keepSpans) spans.push({ startMs: r2(last - t0), gapMs: r2(gap) });
    last = t;
    if (running) timer = setTimeout(tick, intervalMs);
  };
  timer = setTimeout(tick, intervalMs);
  return {
    mark(label) { marks.push({ label, atMs: r2(performance.now() - t0) }); },
    // stop() also records the open gap (from the last tick to now). Without it, a block that ends just before stop() is called
    // in the same task is never seen (found by the download-server area on 2026-12-03: a 631 ms block read as 16 ms).
    stop() {
      running = false; clearTimeout(timer);
      const t = performance.now(); const open = t - last;
      gaps.push(open);
      if (open >= longGapMs && spans.length < keepSpans) spans.push({ startMs: r2(last - t0), gapMs: r2(open), open: true });
      return { ...summarizeGaps(gaps, spans, intervalMs, t - t0), openGapMs: r2(open), marks };
    },
  };
}

/** Which runtime and build this is (Node.js, Bun, Deno or a browser page). */
export function runtimeInfo() {
  const g = globalThis;
  if (g.Deno) return { runtime: 'deno', version: g.Deno.version.deno, engine: 'V8 ' + g.Deno.version.v8, os: `${g.Deno.build.os} ${g.Deno.build.arch}` };
  if (g.Bun) return { runtime: 'bun', version: g.Bun.version, revision: g.Bun.revision, engine: 'JavaScriptCore', os: `${g.process.platform} ${g.process.arch}` };
  if (g.process?.versions?.node) {
    const v = g.process.versions;
    return { runtime: 'node', version: v.node, engine: 'V8 ' + v.v8, libuv: v.uv, openssl: v.openssl, os: `${g.process.platform} ${g.process.arch}` };
  }
  if (g.navigator) return { runtime: 'browser', ua: g.navigator.userAgent, crossOriginIsolated: g.crossOriginIsolated === true };
  return { runtime: 'unknown' };
}

/** Prints one JSON line (the lab's output format: one object per line, easy to grep and parse). */
export function emit(obj) { console.log(JSON.stringify(obj)); }

/** Resolves after the event loop has had one full turn (timers and I/O), in every runtime. */
export function yieldToLoop() {
  return new Promise((resolve) => (typeof setImmediate === 'function' ? setImmediate(resolve) : setTimeout(resolve, 0)));
}
