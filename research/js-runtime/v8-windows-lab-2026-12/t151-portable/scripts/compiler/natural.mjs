// Run: node --allow-natives-syntax natural.mjs   (natural tier-up: no %Optimize... call; status read after every call)
import { spawnSync } from 'node:child_process'; import { fileURLToPath } from 'node:url';
const S = {
  controlPlain: [function plain(a) { return a < 0 ? 0 : a; }, (f) => f(1)],
  controlLoop: [function plainLoop(n) { let s = 0; for (let i = 0; i < n; i++) s += i; return s; }, (f) => f(20)],
  tryCatch: [function tc(a) { try { if (a < 0) throw new Error('neg'); return a; } catch (e) { return 0; } }, (f) => f(1)],
  tryCatchLoop: [function tcl(n) { let s = 0; try { for (let i = 0; i < n; i++) s += i; } catch (e) { s = -1; } return s; }, (f) => f(20)],
  tryCatchThrows: [function tct(a) { try { throw new Error('x'); } catch (e) { return a; } }, (f) => f(1)],
  tryFinally: [function tf(a) { let r = 0; try { r = a * 2; } finally { r += 1; } return r; }, (f) => f(1)],
  argumentsRead: [function ar() { let s = 0; for (let i = 0; i < arguments.length; i++) s += arguments[i]; return s; }, (f) => f(1, 2, 3)],
  argumentsEscapes: [(() => { let kept; return function ae() { kept = arguments; return arguments[0] + kept.length; }; })(), (f) => f(1, 2)],
  argumentsSloppyAlias: [new Function('a', 'a = 2; return arguments[0] + a;'), (f) => f(1)],
  argumentsStrictSpreadApply: [function sa() { 'use strict'; return Math.max.apply(null, arguments); }, (f) => f(1, 2, 3)],
  generator: [function* gen(n) { for (let i = 0; i < n; i++) yield i; }, (f) => { let s = 0; for (const v of f(3)) s += v; return s; }],
  generatorLoop: [function* gen2(n) { let a = 0; while (a < n) { const x = yield a; a += (x ?? 1); } }, (f) => { const g = f(10); let r, s = 0; while (!(r = g.next(2)).done) s += r.value; return s; }],
  forIn: [function fi(o) { let s = 0; for (const k in o) s += o[k]; return s; }, (f) => f({ a: 1, b: 2 })],
  forInMany: [function fim(o) { let s = 0; for (const k in o) s += o[k]; return s; }, (f) => f({ a: 1, b: 2, c: 3, d: 4, e: 5, f: 6, g: 7, h: 8 })],
  evalSimple: [new Function('a', 'return eval("a + 1");'), (f) => f(1)],
  evalLocalVar: [new Function('a', 'var b = a * 2; return eval("b + a");'), (f) => f(1)],
  withSimple: [new Function('o', 'with (o) { return x + 1; }'), (f) => f({ x: 1 })],
  withLocal: [new Function('o', 'var k = 3; with (o) { return x + k; }'), (f) => f({ x: 1 })],
};
const name = process.argv[2];
if (name) {
  const [fn, use] = S[name];
  let first = 0, last = '', best = 0;
  for (let call = 1; call <= 40000; call++) {
    use(fn);
    const s = %GetOptimizationStatus(fn);
    if (s & 64 && !first) first = call;
    best |= s & 64;
    last = s & 64 ? 'TurboFan' : s & 32 ? 'Maglev' : s & 32768 ? 'Sparkplug' : 'Ignition';
  }
  console.log(`first TurboFan at call ${first || 'never'}; status after 40000 calls: ${last}`);
} else for (const n of Object.keys(S)) {
  const r = spawnSync(process.execPath, ['--allow-natives-syntax', '--single-threaded', '--no-turbo-inlining', '--no-maglev-inlining', fileURLToPath(import.meta.url), n], { encoding: 'utf8' });
  console.log(`${n.padEnd(27)} ${r.stdout.trim() || r.stderr.split(/\r?\n/)[0]}`);
}
