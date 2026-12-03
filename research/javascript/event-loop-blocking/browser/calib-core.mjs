// calib-core.mjs (W3 browser area): calibrates the page-side blocking detectors against known blocks.
// Blocks of 20, 50, 100 and 250 ms (busyWait, so the truth is known) are placed in four places of the event loop:
//   timer     : inside a setTimeout(0) callback (one ordinary task)
//   raf       : inside a requestAnimationFrame callback (the rendering step of a frame)
//   microtask : a chain of 10 promise reactions started from a timer task (all run in that task's microtask checkpoint)
//   layout    : forced style and layout: a loop that writes a style and reads offsetHeight on a large DOM, inside a timer task
// plus two "fix" cases (250 ms of work in 5 ms chunks, yielding with scheduler.yield() or setTimeout(0) between chunks).
// For each case it reports what each detector saw in the block's time window:
//   longtask entries, long-animation-frame (LoAF) entries with their script attribution, the largest gap of a
//   requestAnimationFrame loop, the largest gap of the probe's timer heartbeat (lib/probe.mjs) and of a MessageChannel heartbeat.
// Options come from the wrapper script (calib.js, calib-mc.js, calib-quiet.js). Output: one JSON line per case (emit).
import { startHeartbeat, busyWait, runtimeInfo, emit, summarizeGaps } from '/lab/lib/probe.mjs';

const r2 = (x) => (Number.isFinite(x) ? Math.round(x * 100) / 100 : x);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const short = (u) => { try { const p = new URL(u); return p.pathname + (p.search || ''); } catch { return u; } };

// A large DOM for the forced-layout case: 2,000 rows of text in a container whose width the loop changes.
function buildDom() {
  const box = document.createElement('div');
  box.id = 'box'; box.style.cssText = 'width:500px;font:14px sans-serif';
  for (let i = 0; i < 2000; i++) {
    const row = document.createElement('div');
    row.innerHTML = `<span>row ${i}</span> some text that wraps differently when the width changes <b>${i * 7}</b>`;
    box.appendChild(row);
  }
  document.body.appendChild(box);
  return box;
}
/** Forces style and layout again and again for `ms` ms: write a style, read a layout value. Returns the number of layouts. */
export function forcedLayout(box, ms) {
  const end = performance.now() + ms; let n = 0; let h = 0;
  while (performance.now() < end) { box.style.width = (n % 2 ? 500 : 501) + 'px'; h += box.offsetHeight; n++; }
  return { layouts: n, h };
}

/** A MessageChannel heartbeat: re-posts a message to itself as fast as the loop allows (no timer clamp). */
function startMessageHeartbeat(longGapMs = 8, keep = 1000) {
  const ch = new MessageChannel(); const gaps = []; const spans = [];
  const t0 = performance.now(); let last = t0; let running = true;
  ch.port1.onmessage = () => {
    const t = performance.now(); const g = t - last; gaps.push(g);
    if (g >= longGapMs && spans.length < keep) spans.push({ startMs: r2(last - t0), gapMs: r2(g) });
    last = t; if (running) ch.port2.postMessage(0);
  };
  ch.port2.postMessage(0);
  return { t0, stop() { running = false; ch.port1.close(); return summarizeGaps(gaps, spans, 0, performance.now() - t0); } };
}

const yieldOnce = () => (globalThis.scheduler?.yield ? scheduler.yield() : sleep(0));

export async function run({ variant, heartbeat = 'timer', rafLoop = true, sizes = [20, 50, 100, 250], idleMs = 400 } = {}) {
  const box = buildDom();
  const supported = typeof PerformanceObserver !== 'undefined' ? PerformanceObserver.supportedEntryTypes : [];
  const lt = []; const loaf = [];
  if (supported.includes('longtask')) new PerformanceObserver((l) => lt.push(...l.getEntries())).observe({ type: 'longtask', buffered: true });
  if (supported.includes('long-animation-frame')) new PerformanceObserver((l) => loaf.push(...l.getEntries())).observe({ type: 'long-animation-frame', buffered: true });

  // requestAnimationFrame loop: the time of every frame callback (performance.now() at entry).
  const raf = []; let rafOn = rafLoop;
  if (rafLoop) { const f = () => { raf.push(performance.now()); if (rafOn) requestAnimationFrame(f); }; requestAnimationFrame(f); }

  await sleep(500); // settle: the page has loaded, the DOM has been laid out once
  const hbT0 = performance.now();
  const hb = heartbeat === 'timer' ? startHeartbeat({ intervalMs: 1, longGapMs: 8, keepSpans: 1000 }) : null;
  const mc = heartbeat === 'mc' ? startMessageHeartbeat(8) : null;
  await sleep(idleMs);

  const cases = [];
  const place = {
    timer: (ms, rec) => new Promise((r) => setTimeout(() => { rec.s = performance.now(); busyWait(ms); rec.e = performance.now(); r(); }, 0)),
    raf: (ms, rec) => new Promise((r) => requestAnimationFrame(() => { rec.s = performance.now(); busyWait(ms); rec.e = performance.now(); r(); })),
    microtask: (ms, rec) => new Promise((r) => setTimeout(() => {
      rec.s = performance.now(); let p = Promise.resolve();
      for (let i = 0; i < 10; i++) p = p.then(() => busyWait(ms / 10));
      p.then(() => { rec.e = performance.now(); r(); });
    }, 0)),
    layout: (ms, rec) => new Promise((r) => setTimeout(() => { rec.s = performance.now(); rec.layouts = forcedLayout(box, ms).layouts; rec.e = performance.now(); r(); }, 0)),
  };
  for (const placement of Object.keys(place)) {
    for (const ms of sizes) {
      const rec = { placement, sizeMs: ms };
      await place[placement](ms, rec);
      cases.push(rec);
      await sleep(idleMs);
    }
  }
  // The fix: the same 250 ms of work in 5 ms chunks with a yield between chunks.
  for (const how of ['scheduler.yield', 'setTimeout0']) {
    const rec = { placement: 'chunked-' + how, sizeMs: 250, yieldUsed: how === 'scheduler.yield' && !globalThis.scheduler?.yield ? 'setTimeout fallback' : how };
    await new Promise((r) => setTimeout(async () => {
      rec.s = performance.now();
      for (let i = 0; i < 50; i++) { busyWait(5); await (how === 'scheduler.yield' ? yieldOnce() : sleep(0)); }
      rec.e = performance.now(); r();
    }, 0));
    cases.push(rec);
    await sleep(idleMs);
  }
  await sleep(800); // let observers deliver
  rafOn = false;
  const hbSum = hb ? hb.stop() : null; const mcSum = mc ? mc.stop() : null;

  const overlaps = (a0, a1, b0, b1) => a0 <= b1 && b0 <= a1;
  const spanMax = (sum, t0, s, e) => {
    if (!sum) return null;
    let m = 0; for (const sp of sum.longSpans) { const a = t0 + sp.startMs; if (overlaps(a, a + sp.gapMs, s, e)) m = Math.max(m, sp.gapMs); }
    return r2(m); // 0 = no gap of 8 ms or more overlapped the block
  };
  const rafGaps = raf.slice(1).map((t, i) => t - raf[i]).sort((a, b) => a - b);
  emit({ kind: 'header', variant, heartbeat, rafLoop, ...runtimeInfo(), supported,
    rafFrames: raf.length, rafGapP50: r2(rafGaps[Math.floor(rafGaps.length / 2)]), timerFloorP50: hbSum?.gapP50 ?? null, mcFloorP50: mcSum?.gapP50 ?? null,
    mcTicks: mcSum?.ticks ?? null, timerTicks: hbSum?.ticks ?? null });
  for (const c of cases) {
    const blockMs = c.e - c.s;
    const s = c.s; const e = c.e;
    const lts = lt.filter((x) => overlaps(x.startTime, x.startTime + x.duration, s + 1, e - 1));
    const lfs = loaf.filter((x) => overlaps(x.startTime, x.startTime + x.duration, s + 1, e - 1));
    let rafMax = null;
    if (rafLoop || c.placement === 'raf') { rafMax = 0; for (let i = 1; i < raf.length; i++) if (overlaps(raf[i - 1], raf[i], s, e)) rafMax = Math.max(rafMax, raf[i] - raf[i - 1]); }
    emit({ kind: 'case', variant, case: `${c.placement}-${c.sizeMs}`, placement: c.placement, sizeMs: c.sizeMs, blockMs: r2(blockMs), layouts: c.layouts, yieldUsed: c.yieldUsed,
      longtask: supported.includes('longtask') ? lts.map((x) => ({ dur: r2(x.duration), name: x.name, attr: x.attribution?.map((a) => `${a.name}/${a.containerType}`).join(',') })) : 'unsupported',
      loaf: supported.includes('long-animation-frame') ? lfs.map((x) => ({
        dur: r2(x.duration), blocking: r2(x.blockingDuration), startToBlock: r2(s - x.startTime),
        renderStart: x.renderStart ? r2(x.renderStart - x.startTime) : 0, styleAndLayoutStart: x.styleAndLayoutStart ? r2(x.styleAndLayoutStart - x.startTime) : 0,
        renderMs: x.renderStart ? r2(x.startTime + x.duration - x.renderStart) : 0, firstUIEventTimestamp: r2(x.firstUIEventTimestamp),
        scripts: x.scripts.map((sc) => ({ invokerType: sc.invokerType, invoker: sc.invoker, src: short(sc.sourceURL), fn: sc.sourceFunctionName, pos: sc.sourceCharPosition,
          dur: r2(sc.duration), execStartDelay: r2(sc.executionStart - sc.startTime), forcedStyleAndLayout: r2(sc.forcedStyleAndLayoutDuration), pause: r2(sc.pauseDuration) })),
      })) : 'unsupported',
      rafMaxGap: rafMax === null ? null : r2(rafMax),
      timerHbMaxGap: spanMax(hbSum, hbT0, s, e), mcHbMaxGap: mcSum ? spanMax(mcSum, mc.t0, s, e) : null,
    });
  }
  emit({ kind: 'summary', variant, timerHeartbeat: hbSum && { ...hbSum, longSpans: undefined, longSpanCount: hbSum.longSpans.length },
    mcHeartbeat: mcSum && { ...mcSum, longSpans: undefined, longSpanCount: mcSum.longSpans.length },
    longtaskTotal: lt.length, loafTotal: loaf.length, rafGapP90: r2(rafGaps[Math.floor(rafGaps.length * 0.9)]), rafGapMax: r2(rafGaps[rafGaps.length - 1]) });
}
