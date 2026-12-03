// watchdog-worker.mjs: the worker side of watchdog.mjs (see there).
import { parentPort, workerData } from 'node:worker_threads';
import { Session } from 'node:inspector/promises';
import { wallNow } from './culprit-lib.mjs';

const { sab, capture, threshold } = workerData;
const beat = new Int32Array(sab);
let last = Atomics.load(beat, 0); let lastChange = performance.now(); let state = 'watching'; let session = null;
const out = { stall: true };

function topSelf(profile, n = 3) {
  const byId = new Map(profile.nodes.map((x) => [x.id, x])); const self = new Map();
  for (let i = 0; i < profile.samples.length; i++) {
    const cf = byId.get(profile.samples[i]).callFrame; const k = `${cf.functionName || '(anonymous)'}:${cf.lineNumber + 1}`;
    self.set(k, (self.get(k) ?? 0) + (profile.timeDeltas[i + 1] ?? 0));
  }
  return [...self.entries()].sort((a, b) => b[1] - a[1]).slice(0, n).map(([f, us]) => ({ function: f, selfMs: Math.round(us / 100) / 10 }));
}

async function onStall() {
  out.detectedWall = wallNow(); out.silentForMs = Math.round(performance.now() - lastChange);
  if (capture === 'none') return;
  try {
    session = new Session(); session.connectToMainThread();
    if (capture === 'pause') {
      const paused = new Promise((r) => session.once('Debugger.paused', r));
      await session.post('Debugger.enable');
      await session.post('Debugger.pause');
      const ev = await paused; out.pausedWall = wallNow();
      out.frames = ev.params.callFrames.slice(0, 5).map((f) => `${f.functionName || '(anonymous)'} ${f.url.split('/').pop()}:${f.location.lineNumber + 1}`);
      await session.post('Debugger.resume'); out.resumedWall = wallNow(); await session.post('Debugger.disable');
      session.disconnect(); session = null;
    } else if (capture === 'profile') {
      await session.post('Profiler.enable'); await session.post('Profiler.setSamplingInterval', { interval: 100 });
      await session.post('Profiler.start'); out.profilerStartedWall = wallNow();
    }
  } catch (e) { parentPort.postMessage({ error: String(e) }); }
}
async function onRecover() {
  if (capture !== 'profile' || !session) return;
  try {
    const { profile } = await session.post('Profiler.stop');
    out.profileTop = topSelf(profile); session.disconnect(); session = null;
  } catch (e) { parentPort.postMessage({ error: String(e) }); }
}

const timer = setInterval(async () => {
  const v = Atomics.load(beat, 0); const now = performance.now();
  if (v !== last) {
    last = v; lastChange = now;
    if (state === 'stalled') { state = 'recovering'; await onRecover(); state = 'done'; }
  } else if (state === 'watching' && now - lastChange > threshold) { state = 'stalled'; await onStall(); }
}, 5);
parentPort.on('message', (m) => { if (m === 'done') { clearInterval(timer); parentPort.postMessage(out); setTimeout(() => process.exit(0), 10); } });
parentPort.postMessage({ ready: true });
