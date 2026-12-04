// ticks.mjs (T-152): a flat (self-time) tick profile from a V8 --prof log, with the node binary's C++ symbols
// resolved from `nm -C -n -S --defined-only <node>` output. Written because `node --prof-process` on these two
// builds attributed 91 to 96 % of the ticks to the node binary as a whole, without C++ function names.
// Run: node ticks.mjs <v8.log> <nm.txt> [top=40] [filter-regex]
// Each tick's pc is looked up in this order: the node binary's address range (nm symbols: V8/Node C++ functions,
// and Builtins_<name> for builtins run from the binary), then the JIT/builtin code map of the log (code-creation,
// code-move, code-delete, applied in log order up to that tick), then the other shared libraries.
import { readFileSync } from 'node:fs';
const [logFile, nmFile, topArg, filterArg] = process.argv.slice(2);
const top = Number(topArg ?? 40);
const filter = filterArg ? new RegExp(filterArg) : null;

function splitCsv(line) {
  const out = []; let cur = ''; let q = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (q) { if (ch === '"') { if (line[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += ch; }
    else if (ch === '"') q = true; else if (ch === ',') { out.push(cur); cur = ''; } else cur += ch;
  }
  out.push(cur); return out;
}
// nm symbols
const syms = [];
for (const l of readFileSync(nmFile, 'utf8').split('\n')) {
  const m = /^([0-9a-f]+) (?:([0-9a-f]+) )?([tTwW]) (.*)$/.exec(l);
  if (m) syms.push({ a: parseInt(m[1], 16), s: m[2] ? parseInt(m[2], 16) : 0, n: m[4] });
}
syms.sort((x, y) => x.a - y.a);
const findSym = (pc) => {
  let lo = 0, hi = syms.length - 1, best = -1;
  while (lo <= hi) { const mid = (lo + hi) >> 1; if (syms[mid].a <= pc) { best = mid; lo = mid + 1; } else hi = mid - 1; }
  if (best < 0) return null;
  const s = syms[best];
  return s.s && pc >= s.a + s.s ? `(in node, after ${s.n})` : s.n;
};
// code map: start -> {size, name}; a sorted index rebuilt lazily
const code = new Map(); let sorted = null;
const findCode = (pc) => {
  if (!sorted) sorted = [...code.entries()].sort((x, y) => x[0] - y[0]);
  let lo = 0, hi = sorted.length - 1, best = -1;
  while (lo <= hi) { const mid = (lo + hi) >> 1; if (sorted[mid][0] <= pc) { best = mid; lo = mid + 1; } else hi = mid - 1; }
  if (best < 0) return null;
  const [a, e] = sorted[best];
  return pc < a + e.size ? e.name : null;
};
const libs = []; let nodeLib = null;
const counts = new Map(); const vm = new Map(); let total = 0;
const STATES = ['JS', 'GC', 'PARSER', 'BYTECODE_COMPILER', 'COMPILER', 'OTHER', 'EXTERNAL', 'ATOMICS_WAIT', 'IDLE', 'LOGGING'];
for (const line of readFileSync(logFile, 'utf8').split('\n')) {
  if (!line) continue;
  const f = splitCsv(line);
  switch (f[0]) {
    case 'shared-library': {
      const lib = { name: f[1], a: parseInt(f[2], 16), e: parseInt(f[3], 16) };
      libs.push(lib);
      if (/\/bin\/node$/.test(f[1])) nodeLib = nodeLib ? { ...nodeLib, a: Math.min(nodeLib.a, lib.a), e: Math.max(nodeLib.e, lib.e) } : lib;
      break;
    }
    case 'code-creation': {
      const [, type, , , addr, size, name, , state] = f;
      const st = state === undefined ? '' : ({ '~': '~', '^': '^', '+': '+', '*': '*' }[state] ?? state);
      code.set(parseInt(addr, 16), { size: Number(size), name: `${type}: ${st}${name}` }); sorted = null;
      break;
    }
    case 'code-move': {
      const from = parseInt(f[1], 16), to = parseInt(f[2], 16);
      const e = code.get(from); if (e) { code.delete(from); code.set(to, e); sorted = null; }
      break;
    }
    case 'code-delete': code.delete(parseInt(f[1], 16)); sorted = null; break;
    case 'tick': {
      const pc = parseInt(f[1], 16), state = STATES[Number(f[5])] ?? f[5];
      let name;
      if (nodeLib && pc >= nodeLib.a && pc < nodeLib.e) name = 'C++/node: ' + (findSym(pc) ?? '(unresolved)');
      else name = findCode(pc) ?? ((libs.find((l) => pc >= l.a && pc < l.e)?.name ?? '(unknown)') + ' (shared library)');
      if (state === 'GC') name = 'GC | ' + name;
      counts.set(name, (counts.get(name) ?? 0) + 1); vm.set(state, (vm.get(state) ?? 0) + 1); total++;
      break;
    }
  }
}
console.log(`ticks: ${total} | by VM state: ${[...vm].sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${v} (${(100 * v / total).toFixed(1)}%)`).join(', ')}`);
const rows = [...counts].sort((a, b) => b[1] - a[1]).filter(([k]) => !filter || filter.test(k));
for (const [k, v] of rows.slice(0, top)) console.log(`${String(v).padStart(7)} ${(100 * v / total).toFixed(1).padStart(5)}%  ${k.length > 200 ? k.slice(0, 200) + '…' : k}`);
