// input-page.mjs (W3): the page side of input-run.mjs. A button and a text field whose handlers block for a size the runner sets;
// Event Timing (type 'event', durationThreshold 16, the minimum), 'first-input' and LoAF observers record what the browser reports.
import { busyWait } from '/lab/lib/probe.mjs';
const r2 = (x) => (Number.isFinite(x) ? Math.round(x * 100) / 100 : x);
const sup = PerformanceObserver.supportedEntryTypes;
const ev = []; const fi = []; const loaf = []; const evDefault = [];
if (sup.includes('event')) new PerformanceObserver((l) => ev.push(...l.getEntries())).observe({ type: 'event', durationThreshold: 16, buffered: true });
// A second observer with no durationThreshold: the default threshold (104 ms in the spec and in Chromium).
if (sup.includes('event')) new PerformanceObserver((l) => evDefault.push(...l.getEntries())).observe({ type: 'event', buffered: true });
if (sup.includes('first-input')) new PerformanceObserver((l) => fi.push(...l.getEntries())).observe({ type: 'first-input', buffered: true });
if (sup.includes('long-animation-frame')) new PerformanceObserver((l) => loaf.push(...l.getEntries())).observe({ type: 'long-animation-frame', buffered: true });
let block = 0; let label = ''; const handled = []; const seen = [];
// A named function so that profilers and LoAF attribution can show it.
function slowClickWork(ms) { return busyWait(ms); }
const b = document.getElementById('b'); const inp = document.getElementById('i');
for (const t of ['pointerdown', 'pointerup', 'mousedown', 'mouseup']) b.addEventListener(t, (e) => seen.push({ type: e.type, isTrusted: e.isTrusted, label }));
b.addEventListener('click', (e) => { const s = performance.now(); slowClickWork(block); handled.push({ type: e.type, isTrusted: e.isTrusted, timeStamp: r2(e.timeStamp), handlerStart: r2(s), handlerMs: r2(performance.now() - s), block, label }); b.textContent = 'clicked ' + handled.length; });
inp.addEventListener('keydown', (e) => { const s = performance.now(); slowClickWork(block); handled.push({ type: e.type, isTrusted: e.isTrusted, timeStamp: r2(e.timeStamp), handlerStart: r2(s), handlerMs: r2(performance.now() - s), block, label }); });
globalThis.__lab = {
  set(ms, l) { block = ms; label = l; return 'ok'; },
  focusInput() { inp.focus(); return document.activeElement === inp; },
  untrustedClick(ms, l) { block = ms; label = l; b.click(); b.dispatchEvent(new MouseEvent('click', { bubbles: true })); return 'ok'; },
  finish() {
    const entries = ev.map((e) => ({ name: e.name, start: r2(e.startTime), dur: e.duration, interactionId: e.interactionId,
      inputDelay: r2(e.processingStart - e.startTime), processing: r2(e.processingEnd - e.processingStart), presentation: r2(e.startTime + e.duration - e.processingEnd),
      target: e.target?.id || null }));
    const byInteraction = {};
    for (const e of entries) if (e.interactionId) byInteraction[e.interactionId] = Math.max(byInteraction[e.interactionId] || 0, e.dur);
    const interactions = Object.values(byInteraction).sort((a, c) => c - a);
    const defaultThreshold = { count: evDefault.length, minDur: evDefault.length ? Math.min(...evDefault.map((e) => e.duration)) : null, names: [...new Set(evDefault.map((e) => e.name))] };
    return JSON.stringify({ handled, seen, entries, defaultThreshold, firstInput: fi.map((e) => ({ name: e.name, dur: e.duration, inputDelay: r2(e.processingStart - e.startTime) })),
      interactionCount: performance.interactionCount ?? null, interactionsSeen: interactions.length,
      inpEstimate: interactions.length ? interactions[Math.min(interactions.length - 1, Math.floor(interactions.length / 50))] : null,
      loaf: loaf.map((x) => ({ start: r2(x.startTime), dur: r2(x.duration), blocking: r2(x.blockingDuration), firstUIEventTimestamp: r2(x.firstUIEventTimestamp),
        scripts: x.scripts.map((s) => ({ invokerType: s.invokerType, invoker: s.invoker, fn: s.sourceFunctionName, src: s.sourceURL.replace(location.origin, ''), dur: r2(s.duration) })) })) });
  },
};
globalThis.__ready = true;
