// inspect-pause-client.mjs proto=cdp|webkit url=<ws url or http://host:port for /json/list>
// Attaches to a runtime's inspector from ANOTHER process while the target's main thread is blocked, sends Debugger.pause,
// and prints the paused call stack: can a debugger see what is blocking the loop, during the block?
// cdp = Chrome DevTools Protocol (Deno, Node.js); webkit = WebKit Inspector Protocol (Bun).
// Lab script of knowledge/js-runtime/event-loop-blocking/ (area bun-deno). Runs in Bun or Deno (global WebSocket).
const argv = globalThis.Deno ? Deno.args : process.argv.slice(2);
const args = Object.fromEntries(argv.map((a) => [a.slice(0, a.indexOf('=')), a.slice(a.indexOf('=') + 1)]));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const t0 = performance.now(); const at = () => Math.round(performance.now() - t0);
let wsUrl = args.url;
for (let i = 0; wsUrl.startsWith('http') && i < 50; i++) {
  try { const list = await (await fetch(`${args.url}/json/list`)).json(); wsUrl = list[0].webSocketDebuggerUrl; } catch { await sleep(100); }
}
const ws = new WebSocket(wsUrl);
let id = 0; const pending = new Map(); const events = [];
const send = (method, params = {}) => new Promise((resolve) => { const i = ++id; pending.set(i, resolve); ws.send(JSON.stringify({ id: i, method, params })); });
ws.onmessage = (ev) => {
  const m = JSON.parse(ev.data);
  if (m.id && pending.has(m.id)) { pending.get(m.id)({ ...m, atMs: at() }); pending.delete(m.id); }
  else if (m.method) events.push({ method: m.method, atMs: at(), params: m.params });
};
await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
const replies = {};
if (args.proto === 'webkit') {
  replies.inspectorEnable = await send('Inspector.enable');
  replies.debuggerEnable = await send('Debugger.enable');
  // Bun only pauses once breakpoints are active (see knowledge/bun/fundamentals/watch-hot-and-debugging.md, Edge cases).
  replies.breakpointsActive = await send('Debugger.setBreakpointsActive', { active: true });
  replies.initialized = await send('Inspector.initialized');
} else {
  replies.runtimeEnable = await send('Runtime.enable');
  replies.debuggerEnable = await send('Debugger.enable');
}
await sleep(Number(args.waitMs ?? 1800)); // the target is now inside its 3 s block
const tPause = at();
const pauseReply = await Promise.race([send('Debugger.pause'), sleep(5000).then(() => ({ timeout: true }))]);
for (let i = 0; i < 40 && !events.some((e) => e.method === 'Debugger.paused'); i++) await sleep(50); // up to 2 s more
const paused = events.find((e) => e.method === 'Debugger.paused');
const frames = paused ? (paused.params.callFrames || []).slice(0, 5).map((c) => c.functionName || '(anonymous)') : null;
if (paused) await send('Debugger.resume');
console.log(JSON.stringify({ case: 'inspect-pause', proto: args.proto, wsUrl: wsUrl.replace(/[0-9a-f-]{36}/, '<uuid>'), pauseSentAtMs: tPause,
  pauseReplyAtMs: pauseReply.atMs ?? null, pauseReplyError: pauseReply.error ?? (pauseReply.timeout ? 'no reply in 5 s' : null),
  pausedEventAtMs: paused?.atMs ?? null, pausedReason: paused?.params?.reason ?? null, frames,
  enableErrors: Object.fromEntries(Object.entries(replies).filter(([, v]) => v.error).map(([k, v]) => [k, v.error])) }));
ws.close();
