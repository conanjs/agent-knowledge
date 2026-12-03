// gen-runs.mjs: builds runs.json, the run list of run-matrix.ps1, from scripts/manifest.json (the commands as the docs
// give them) and the hand-checked classification below. Usage: node gen-runs.mjs <lab root>
// Entry: { doc, id, script, flags[], args[], kind, repeat, env{}, grep, sed[pattern, replacement], merge, b14, special,
//          wsl }
//   kind: behavior (prints counts, sizes, states: phase 1), timing (prints times: phase 2), quiet (a count the doc
//         saw change under load: phase 2); repeat: runs per build, as the doc did; b14: on Node.js 25.7.0 (V8 14.1)
//         also run the doc's "14.1 masks" copy ("also"), or only that copy ("only", the doc's timing scripts on E4);
//   special: a handler in run-matrix.ps1 for the doc's shell pipelines (engine catalog), instead of one node command;
//   wsl: also a T-55 timing run on the Linux x64 builds in WSL (the doc's E2 and E9 "not run" or "not judged" cells).
import fs from 'node:fs';
import path from 'node:path';
const lab = process.argv[2];
const manifest = JSON.parse(fs.readFileSync(path.join(lab, 'scripts', 'manifest.json'), 'utf8'));
const runs = [];
const tokens = (s) => [...s.matchAll(/'([^']*)'|"([^"]*)"|(\S+)/g)].map((m) => m[1] ?? m[2] ?? m[3]);
// "node <flags> <script> <args>" -> { flags, script, args }
function parseNode(cmd, script) {
  const t = tokens(cmd.replace(/\s+#.*$/, '').replace(/^.*?\bnode(?:\.exe)? /, ''));
  const i = t.indexOf(script);
  if (i < 0) throw new Error(`${script} not in: ${cmd}`);
  return { flags: t.slice(0, i), args: t.slice(i + 1).filter((x) => !x.startsWith('#') && x !== '(also' && !/^=\d+\)$/.test(x) && x !== 'and') };
}
const first = (doc, name) => manifest.find((m) => m.doc === doc && m.name === name);

// ---- compiler: the "Run:" line of each script; 3 timing scripts; 12 scripts have a 14.1-mask copy
const compilerTiming = new Set(['loops-bench.mjs', 'loops-var.mjs', 'warmup.mjs']);
const compilerB14 = new Set(['toobig.mjs', 'tierup.mjs', 'escape.mjs', 'calls.mjs', 'callforms.js', 'self.mjs', 'natural.mjs', 'builtins-inline.mjs', 'tiers.mjs', 'bits-extra.mjs', 'loops-bench.mjs', 'loops-var.mjs']);
for (const m of manifest.filter((x) => x.doc === 'compiler' && x.name && x.line < 1700)) {
  const cmd = m.commands.find((c) => c.startsWith('docker run'));
  const { flags, args } = parseNode(cmd.replace(/^docker run .*? node:24\.22\.1-alpine /, ''), m.name);
  const timing = compilerTiming.has(m.name);
  runs.push({ doc: 'compiler', id: m.name.replace(/\.m?js$/, ''), script: m.name, flags, args, kind: timing ? 'timing' : 'behavior', repeat: timing ? 3 : 1,
    b14: compilerB14.has(m.name) ? (timing ? 'only' : 'also') : null, wsl: timing, line: m.line,
    // bits-extra.mjs waits in a loop for bit 64 (TurboFan on V8 13.6); with V8 14.1's bits, as written, that wait never
    // ends (the doc stopped it after two minutes on E2; here a run on 25.7.0 was stopped after 24 minutes): 120 s cap
    ...(m.name === 'bits-extra.mjs' ? { timeout: 120 } : {}) });
}

// ---- object: the sh block's command, with its grep and sed filters
const objectTiming = new Set(['dicttime.mjs', 'concat.mjs', 'concat-var.mjs', 'proxytime.mjs', 'holey.mjs', 'prealloc.mjs']);
const objNames = ['debugprint.mjs', 'flags.mjs', 'silent.mjs', 'values.mjs', 'smi.js', 'gen.mjs', 'fields.mjs', 'fieldmem.mjs', 'fieldmem-var.mjs', 'inobject.mjs', 'dicttime.mjs', 'delete.mjs', 'dellast.mjs', 'delete-var.mjs', 'limits.mjs', 'limits2.mjs', 'soft.mjs', 'limits-var.mjs', 'acc.mjs', 'intkeys.mjs', 'kinds.mjs', 'fill.mjs', 'fill-var.mjs', 'sparse.mjs', 'typed.mjs', 'strtype.mjs', 'twobyte.mjs', 'slice-keep.mjs', 'concat.mjs', 'concat-var.mjs', 'shapes.mjs', 'proxytime.mjs', 'mem.mjs', 'holey.mjs', 'prealloc.mjs'];
for (const m of manifest.filter((x) => x.doc === 'object' && objNames.includes(x.name))) {
  const cmd = m.commands.find((c) => c.includes('node:24.22.1-alpine node')) ?? m.commands[0];
  const [main, ...pipes] = cmd.replace(/^docker run .*? node:24\.22\.1-alpine /, '').split(/ \| /);
  const merge = / 2>&1$/.test(main);
  const { flags, args } = parseNode(main.replace(/ 2>&1$/, ''), m.name);
  let grep = null, sed = null;
  for (const p of pipes) {
    const g = p.match(/^grep -E '(.*)'$/); if (g) grep = g[1];
    const s = p.match(/^sed -E 's\/(.*)\/(.*)\/g'$/); if (s) sed = [s[1], s[2]];
  }
  const timing = objectTiming.has(m.name);
  const id = m.name.replace(/\.m?js$/, '') + (flags.some((f) => f.startsWith('--fast-properties-soft-limit')) ? '-soft40' : '');
  runs.push({ doc: 'object', id, script: m.name, flags, args, kind: timing ? 'timing' : 'behavior', repeat: timing ? 3 : 1, grep, sed, merge, wsl: timing, line: m.line });
}
// object: build facts and heap limit (section 1.x "Lab: build facts"), as a node -p probe
runs.push({ doc: 'object', id: 'buildfacts', script: null, flags: ['--max-old-space-size=8192', '-p', 'const c=process.config.variables; JSON.stringify({v:process.version,v8:process.versions.v8,arch:process.arch,pc:c.v8_enable_pointer_compression,smi31:c.v8_enable_31bit_smis_on_64bit_arch,sandbox:c.v8_enable_sandbox,objprint:c.v8_enable_object_print,limitMiB:require("v8").getHeapStatistics().heap_size_limit/2**20})'], args: [], kind: 'behavior', repeat: 1, note: 'the doc prints these fields; heap limit with --max-old-space-size=8192' });
runs.push({ doc: 'object', id: 'litprobe', script: 'litprobe.mjs', flags: ['--allow-natives-syntax'], args: [], kind: 'behavior', repeat: 1, note: 'matrix probe (limits.mjs differences)' });

// ---- memory: every "$ node ..." line before the matrix part
const memTiming = new Set(['gc-trace.mjs', 'gc-major.mjs', 'lazy-timing.mjs', 'code-cache.mjs', 'snapshot.mjs', 'compile-cache.mjs', 'forced-gc.mjs']);
const memWsl = new Set(['lazy-timing.mjs', 'forced-gc.mjs']);
const memQuiet = new Set(['pretenure-count.mjs']);
const memRepeat3 = new Set(['pretenure-count.mjs', 'external.mjs', ...memTiming]);
const seen = new Set();
for (const m of manifest.filter((x) => x.doc === 'memory' && x.name)) {
  for (const c of m.commands) {
    const name = c.match(/([\w-]+\.mjs)/)?.[1];
    if (name !== m.name) continue;
    const variants = /\(also =16 and =64\)/.test(c) ? ['1', '16', '64'].map((v) => c.replace(/--max-semi-space-size=1/, `--max-semi-space-size=${v}`).replace(/\s+\(also.*$/, '')) : [c];
    for (const v of variants) {
      const { flags, args } = parseNode(v, m.name);
      const key = [m.name, ...flags, ...args].join(' ');
      if (seen.has(key)) continue; seen.add(key);
      const id = [m.name.replace(/\.mjs$/, ''), ...flags.map((f) => f.replace(/^--/, '').replace(/[=]/g, '')), ...args].join('_')
        .replace(/max-old-space-size/g, 'old').replace(/max-semi-space-size/g, 'semi').replace(/min-semi-space-size/g, 'minsemi')
        .replace(/allow-natives-syntax/g, 'natives').replace(/expose-gc/g, 'gc').replace(/trace-pretenuring-statistics/g, 'tps').replace(/trace-gc/g, 'tgc');
      const kind = memQuiet.has(m.name) ? 'quiet' : memTiming.has(m.name) ? 'timing' : 'behavior';
      runs.push({ doc: 'memory', id, script: m.name, flags, args, kind, repeat: memRepeat3.has(m.name) ? 3 : 1, wsl: memWsl.has(m.name), line: m.line });
    }
  }
}

// ---- engine: the doc's sh scripts, split into their behaviour part (phase 1) and their timing part (phase 2)
const E = (o) => runs.push({ doc: 'engine', flags: [], args: [], repeat: 1, ...o });
E({ id: 'mega-timing', script: 'mega.mjs', kind: 'timing', repeat: 3, wsl: true, note: 'mega.sh line 2: node mega.mjs' });
E({ id: 'mega-ic', script: null, special: 'mega-ic', kind: 'behavior', note: 'mega.sh lines 3-8: IC log of mega.mjs and five.mjs, the flag' });
E({ id: 'overflow-deopt', script: null, special: 'overflow-deopt', kind: 'behavior', repeat: 3, note: 'overflow.sh line 1 (the doc: the deopt line is a race on some builds)' });
E({ id: 'deopt-cost', script: 'deopt-cost.mjs', kind: 'timing', repeat: 3, wsl: true, note: 'overflow.sh line 2' });
E({ id: 'big', script: null, special: 'big', kind: 'behavior', note: 'big.sh' });
E({ id: 'evalcost-timing', script: 'evalcost.mjs', flags: ['--allow-natives-syntax', '--trace-gc'], kind: 'timing', repeat: 3, special: 'evalcost-awk', wsl: true, note: 'evalcost.sh line 1' });
E({ id: 'evalcost-bytecode', script: null, special: 'evalcost-bytecode', kind: 'behavior', note: 'evalcost.sh lines 2-5' });
E({ id: 'access', script: 'access.mjs', flags: ['--allow-natives-syntax'], kind: 'timing', repeat: 3, wsl: true });
E({ id: 'loops', script: 'loops.mjs', flags: ['--allow-natives-syntax'], kind: 'timing', repeat: 3, wsl: true });
for (const p of ['none', 'species', 'iterator', 'elements']) E({ id: `protect-${p}`, script: 'protect.mjs', flags: ['--allow-natives-syntax'], args: [p], kind: 'timing', repeat: 3, wsl: true });
E({ id: 'setproto', script: 'setproto.mjs', flags: ['--allow-natives-syntax'], kind: 'timing', repeat: 3, wsl: true });
E({ id: 'status', script: 'status.js', flags: ['--allow-natives-syntax'], kind: 'behavior' });
E({ id: 'constlet', script: null, special: 'constlet', kind: 'behavior', note: 'constlet.sh' });
E({ id: 'status-bits', script: 'status-bits.mjs', flags: ['--allow-natives-syntax'], kind: 'behavior', note: 'matrix probe' });
for (const k of ['1000', '3000', '6000']) E({ id: `big-maglev-${k}`, script: 'big-maglev.mjs', flags: ['--allow-natives-syntax'], args: [k], kind: 'behavior', note: 'matrix probe' });

// ---- language: "run as" in each summary; once per build
for (const m of manifest.filter((x) => x.doc === 'language' && x.name)) {
  const { flags, args } = parseNode(m.commands[0], m.name);
  runs.push({ doc: 'language', id: m.name.replace(/\.mjs$/, ''), script: m.name, flags, args, kind: 'behavior', repeat: 1, line: m.line });
}
// ---- nodejs: "node <script>"; threadpool 3 times unset and 3 times with UV_THREADPOOL_SIZE=8
for (const m of manifest.filter((x) => x.doc === 'nodejs' && x.name)) {
  const id = m.name.replace(/\.mjs$/, '');
  runs.push({ doc: 'nodejs', id, script: m.name, flags: [], args: [], kind: 'behavior', repeat: id === 'threadpool' ? 3 : 1, line: m.line });
  if (id === 'threadpool') runs.push({ doc: 'nodejs', id: 'threadpool-uv8', script: m.name, flags: [], args: [], env: { UV_THREADPOOL_SIZE: '8' }, kind: 'behavior', repeat: 3, line: m.line });
}
fs.writeFileSync(path.join(lab, 'runs.json'), JSON.stringify(runs, null, 1) + '\n');
const by = (k) => runs.reduce((a, r) => ((a[r[k]] = (a[r[k]] ?? 0) + 1), a), {});
console.log('entries', runs.length, JSON.stringify(by('doc')), JSON.stringify(by('kind')), 'wsl', runs.filter((r) => r.wsl).length);
