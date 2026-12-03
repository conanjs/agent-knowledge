// TypeScript (package mounted at /ts): helpers emitted per target for one module, then the ES2015 and ES2022
// output run: microtask turns for 1,000 awaits and private-field helper calls for 1,000 increments.
import { createRequire } from 'node:module';
const ts = createRequire(import.meta.url)('D:/Company/labs-windows/js/ts-pkg/node_modules/typescript');
const src = `
export async function total(ids: number[], load: (id: number) => Promise<number>) {
  let sum = 0; for (const id of ids) sum += await load(id); return sum;
}
export async function* pages(fetchPage: (n: number) => Promise<string[]>) {
  for (let n = 0; ; n++) { const p = await fetchPage(n); if (!p.length) return; yield* p; }
}
export const withFlag = (o: object) => ({ ...o, flag: true });
export class Counter { #n = 0; inc() { return ++this.#n; } }
`;
const emit = (target) => ts.transpileModule(src, { compilerOptions: { target: ts.ScriptTarget[target], module: ts.ModuleKind.ESNext } }).outputText;
console.log('TypeScript', ts.version);
for (const target of ['ES2015', 'ES2017', 'ES2018', 'ES2022']) {
  const out = emit(target), helpers = [...new Set(out.match(/__[a-zA-Z]+(?=\s*=\s*\(this)/g) ?? [])];
  console.log(target.padEnd(7), '| emitted lines:', String(out.split('\n').length).padStart(3), '| helpers:', helpers.join(', ') || 'none');
}
async function countTicks(work) {
  let ticks = 0, done = false; const spin = () => { if (!done) { ticks++; queueMicrotask(spin); } };
  queueMicrotask(spin); await work(); done = true; return ticks;
}
for (const target of ['ES2015', 'ES2022']) {
  const calls = {};
  globalThis.__count = (name, f) => function (...a) { calls[name] = (calls[name] ?? 0) + 1; return f.apply(this, a); };
  // Wrap each private-field helper where it is defined, so every call is counted.
  const out = emit(target).replace(/var (__classPrivateField(?:Get|Set)) = ([\s\S]*?\n\};)/g, (_, name, body) => `var ${name} = globalThis.__count("${name}", ${body.slice(0, -1)});`);
  const mod = await import('data:text/javascript,' + encodeURIComponent(out));
  const ticks = await countTicks(() => mod.total(Array.from({ length: 1000 }, (_, i) => i), (id) => Promise.resolve(id)));
  const c = new mod.Counter(); for (let i = 0; i < 1000; i++) c.inc();
  console.log(target, '| microtask turns for 1000 awaits:', ticks, '| private-field helper calls for 1000 inc():', JSON.stringify(calls));
}
