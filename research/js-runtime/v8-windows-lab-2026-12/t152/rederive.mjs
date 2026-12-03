// rederive.mjs (T-152, phase B): re-derive every number the docs quote from the raw lab files, not from reports.
// Run (from this folder): node rederive.mjs > rederive.txt
import { readFileSync, readdirSync, existsSync } from 'node:fs';
const out = (s = '') => console.log(s);
const stdout = (f) => { const t = readFileSync(f, 'utf8').replace(/\r/g, ''); const a = t.indexOf('# ---- stdout\n'), b = t.indexOf('# ---- stderr'); return t.slice(a + 14, b); };
const header = (f) => readFileSync(f, 'utf8').replace(/\r/g, '').split('\n').slice(0, 4).join(' | ');
const rng = (a) => { const s = [...a].sort((x, y) => x - y); return s.length ? (s[0] === s.at(-1) ? `${s[0]}` : `${s[0]} to ${s.at(-1)}`) : 'none'; };
const R = [1, 2, 3], B = ['c', 'n'];
const num = (re, t) => { const m = re.exec(t); return m ? Number(m[1]) : NaN; };

out('== 1. Reproduction (runs/repro-*, 3 rounds per build), medians of each run, range over the 3 runs');
const repro = {};
for (const b of B) for (const r of R) {
  const sp = stdout(`runs/repro-setproto-${b}-r${r}.txt`), pr = stdout(`runs/repro-protect-elements-${b}-r${r}.txt`);
  const ac = stdout(`runs/repro-access-${b}-r${r}.txt`), lv = stdout(`runs/repro-loops-var-${b}-r${r}.txt`);
  const put = (k, v) => ((repro[k] ??= { c: [], n: [] })[b].push(v));
  for (const k of ['viaClass', 'viaLiteral', 'viaCreate', 'viaSetPrototypeOf']) put(`setproto ${k}`, num(new RegExp(`${k}: 1e6 objects, median of 7 runs ([0-9.]+) ms`), sp));
  put('protect elements spread', num(/spread \[\.\.\.a\] ([0-9.]+) ms/, pr)); put('protect elements a.map(f)', num(/a\.map\(f\) ([0-9.]+) ms/, pr)); put('protect elements a.slice()', num(/a\.slice\(\) ([0-9.]+) ms/, pr));
  put('access plain', num(/plain data property: median of 7 runs ([0-9.]+) ms/, ac)); put('access class getter', num(/getter on a class: median of 7 runs ([0-9.]+) ms/, ac));
  put('access literal getter', num(/getter in an object literal: median of 7 runs ([0-9.]+) ms/, ac)); put('access Proxy', num(/Proxy with a get trap: median of 7 runs ([0-9.]+) ms/, ac));
  for (const m of lv.matchAll(/^(sum|odd squares)\s+(\d+) items x\s+(\d+) calls: for\s+([0-9.]+) ms, forEach\s+([0-9.]+) ms \(x[0-9.]+\), reduce\s+([0-9.]+) ms \(x[0-9.]+\); tiers after: (\S+)/gm)) {
    put(`loops-var ${m[1]} ${m[2]} for`, Number(m[4])); put(`loops-var ${m[1]} ${m[2]} forEach`, Number(m[5])); put(`loops-var ${m[1]} ${m[2]} reduce`, Number(m[6]));
    put(`loops-var ${m[1]} ${m[2]} tiers`, m[7]);
  }
}
for (const [k, v] of Object.entries(repro)) out(`${k.padEnd(40)} E9c ${typeof v.c[0] === 'string' ? [...new Set(v.c)].join(',') : rng(v.c)} | E9n ${typeof v.n[0] === 'string' ? [...new Set(v.n)].join(',') : rng(v.n)}`);

out('\n== 2. Variants (runs/*v-*, 3 rounds per build)');
const vr = {};
const vput = (k, b, v) => ((vr[k] ??= { c: [], n: [] })[b].push(v));
for (const f of readdirSync('runs').filter((f) => /^(oddv|protov|protectv|accessv|ctl)-/.test(f))) {
  const m = /^(.*)-(c|n)-r(\d)\.txt$/.exec(f); if (!m) continue; const [, lab, b] = m; const t = stdout(`runs/${f}`);
  if (lab.startsWith('oddv')) for (const x of t.matchAll(/^odd\s+(\d+) items x\s+\d+ calls: for\s+([0-9.]+) ms, forEach\s+([0-9.]+) ms, reduce\s+([0-9.]+) ms; tiers after: (\S+); s at the end of one call (\d+) \(a Smi here: (\w+)\)/gm)) {
    vput(`${lab} ${x[1]} for`, b, Number(x[2])); vput(`${lab} ${x[1]} forEach`, b, Number(x[3])); vput(`${lab} ${x[1]} reduce`, b, Number(x[4])); vput(`${lab} ${x[1]} s,Smi`, b, `${x[6]},${x[7]}`);
  }
  if (lab.startsWith('protov')) vput(lab, b, num(/median of 7 runs ([0-9.]+) ms/, t));
  if (lab.startsWith('protectv')) { vput(`${lab} ms`, b, num(/median of 7 runs of \d+ calls ([0-9.]+) ms/, t)); vput(`${lab} ns/element`, b, num(/\(([0-9.]+) ns per element\)/, t)); }
  if (lab.startsWith('accessv')) vput(lab, b, num(/median of 7 runs ([0-9.]+) ms/, t));
  if (lab === 'ctl') for (const x of t.matchAll(/^(\S.{43})\s+median\s+([0-9.]+) ms/gm)) vput(`ctl ${x[1].trim()}`, b, Number(x[2]));
}
for (const [k, v] of Object.entries(vr).sort()) out(`${k.padEnd(48)} E9c ${typeof v.c[0] === 'string' ? [...new Set(v.c)].join(' ') : rng(v.c)} | E9n ${typeof v.n[0] === 'string' ? [...new Set(v.n)].join(' ') : rng(v.n)}`);

out('\n== 3. Odd squares, single runs (runs/fb-odd-*, gc-odd-*, deopt-odd-*, optcode-loops-var-*)');
for (const b of B) {
  const fb = readFileSync(`runs/fb-odd-${b}.txt`, 'utf8').replace(/\r/g, '');
  const sec = [...fb.matchAll(/^---- (.*)$/gm)].map((m) => m[1]);
  const numberSlots = []; let cur = '';
  for (const l of fb.split('\n')) { if (l.startsWith('---- ')) cur = l.slice(5); if (/BinaryOp:Number/.test(l)) numberSlots.push(`${cur}: ${l.trim().replace(/ \{$/, '')}`); }
  out(`E9${b} feedback: ${sec.find((s) => s.startsWith('s after')) ?? ''} | BinaryOp:Number slots: ${numberSlots.join('; ') || 'none'}`);
  out(`E9${b} scavenges: odd.mjs ${(readFileSync(`runs/gc-odd-${b}.txt`, 'utf8').match(/Scavenge/g) ?? []).length}, proto-one literal ${(readFileSync(`runs/gc-literal-${b}.txt`, 'utf8').match(/Scavenge/g) ?? []).length}, protect-one elements slice ${(readFileSync(`runs/gc-slice-${b}.txt`, 'utf8').match(/Scavenge/g) ?? []).length}`);
  out(`E9${b} deopts with reason "not a Smi" in odd.mjs: ${(readFileSync(`runs/deopt-odd-${b}.txt`, 'utf8').match(/reason: not a Smi/g) ?? []).length}`);
  const oc = readFileSync(`runs/optcode-loops-var-${b}.txt`, 'utf8');
  out(`E9${b} optimized code of the "for" functions: ${(oc.match(/^optimization_id/gm) ?? []).length} compilations, vcvtlsi2sd ${(oc.match(/vcvtlsi2sd/g) ?? []).length}, vaddsd ${(oc.match(/vaddsd/g) ?? []).length}`);
  for (const k of ['literal', 'spo']) { const bc = readFileSync(`runs/bytecode-${k}-${b}.txt`, 'utf8'); out(`E9${b} bytecode ${k}: ${[...new Set(bc.match(/CallRuntime \[\w+\]|InvokeIntrinsic \[\w+\]|CallProperty\d? |CreateObjectLiteral/g) ?? [])].join(', ')}`); }
}

out('\n== 4. run-log.csv: start CPU (2-second average of \\Processor(_Total)\\% Processor Time) per group');
const rows = readFileSync('run-log.csv', 'utf8').replace(/\r/g, '').split('\n').slice(1).filter(Boolean).map((l) => { const f = l.split(','); return { start: f[0], label: f[1], b: f[2], cpu: Number(f[3]), quiet: f[4], tries: f[5], exit: f[7] }; });
const groups = { 'smoke': /^smoke/, 'phase A reproduction': /^repro-/, 'phase A profiles and traces': /^(prof|fb|gc|deopt|optcode|bytecode)-/, 'phase A variants and controls': /^(oddv|protov|protectv|accessv|ctl)-/, 'phase A2 (counters, profiles)': /^a2-/ };
for (const [g, re] of Object.entries(groups)) {
  const rs = rows.filter((r) => re.test(r.label)); if (!rs.length) continue;
  const cpus = rs.map((r) => r.cpu).sort((a, b) => a - b);
  out(`${g}: ${rs.length} runs, ${rs[0].start} to ${rs.at(-1).start}, start CPU ${cpus[0]} to ${cpus.at(-1)} % (median ${cpus[cpus.length >> 1]}), quiet on the first try ${rs.filter((r) => r.quiet === 'True' && r.tries === '1').length}, exit not 0: ${rs.filter((r) => r.exit !== '0').length}`);
}
const all = rows.map((r) => r.cpu).sort((a, b) => a - b);
out(`all: ${rows.length} runs, start CPU ${all[0]} to ${all.at(-1)} %, median ${all[all.length >> 1]}`);

out('\n== 5. Hardware counters (perf/runs/a2-cnt-*): long run minus short run, per object or element, median of 3 rounds');
const cnt = (f) => Object.fromEntries([...readFileSync(`perf/runs/${f}.txt`, 'utf8').match(/^# counters: .*$/m)[0].matchAll(/([a-z-]+)=([0-9.]+)/g)].map((m) => [m[1], Number(m[2])]));
const K = ['cycles', 'instructions', 'branches', 'branch-misses', 'task-clock-ns'];
const med = (a) => [...a].sort((x, y) => x - y)[a.length >> 1];
const C = {};
for (const [name, s, l] of [['literal', 'literal-1', 'literal-8'], ['spo', 'spo-1', 'spo-8'], ['slice', 'slice-1', 'slice-101']]) {
  for (const b of B) {
    const per = R.map((r) => { const a = cnt(`a2-cnt-${s}-${b}-r${r}`), z = cnt(`a2-cnt-${l}-${b}-r${r}`); return Object.fromEntries(K.map((k) => [k, (z[k] - a[k]) / 7e6])); });
    const m = Object.fromEntries(K.map((k) => [k, med(per.map((x) => x[k]))])); m.ipc = m.instructions / m.cycles; C[`${name}-${b}`] = m;
    out(`${name} E9${b}: cycles ${m.cycles.toFixed(0)} (rounds ${per.map((x) => x.cycles.toFixed(0)).join('/')}), instructions ${m.instructions.toFixed(0)} (${per.map((x) => x.instructions.toFixed(0)).join('/')}), branches ${m.branches.toFixed(0)}, branch misses ${m['branch-misses'].toFixed(3)} (${per.map((x) => x['branch-misses'].toFixed(3)).join('/')}), task-clock ${m['task-clock-ns'].toFixed(1)} ns, IPC ${m.ipc.toFixed(2)}`);
  }
  const c = C[`${name}-c`], n = C[`${name}-n`];
  out(`${name} E9n vs E9c: cycles +${(100 * (n.cycles / c.cycles - 1)).toFixed(1)} %, instructions +${(100 * (n.instructions / c.instructions - 1)).toFixed(1)} %, branches +${(100 * (n.branches / c.branches - 1)).toFixed(1)} %, time +${(n['task-clock-ns'] - c['task-clock-ns']).toFixed(1)} ns; extra instructions at E9c's IPC = ${(100 * (n.instructions - c.instructions) / c.ipc / (n.cycles - c.cycles)).toFixed(0)} % of the extra cycles`);
}
for (const f of ['a2-smoke-counters-c', 'a2-smoke-counters-n']) out(`${f}: ${(readFileSync(`perf/runs/${f}.txt`, 'utf8').match(/^# counters: .*$/m) ?? ['none'])[0]}`);

out('\n== 6. Tick attribution (perf/ann/<case>-<build>.json, from the 18 logs in perf/prof)');
for (const cs of ['literal', 'spo', 'slice']) {
  const c = JSON.parse(readFileSync(`perf/ann/${cs}-c.json`, 'utf8')), n = JSON.parse(readFileSync(`perf/ann/${cs}-n.json`, 'utf8'));
  const cage = (o) => Object.entries(o).filter(([k]) => k.startsWith('cage-')).reduce((a, [, v]) => a + v, 0);
  const gap = n.ticks.total - c.ticks.total, gc = n.ticks.cxx - c.ticks.cxx;
  const ke = cage(n.exact), ks = cage(n.shifted);
  out(`${cs}: logs ${n.logs.length}+${c.logs.length}; ticks E9c ${c.ticks.total} (C++ ${c.ticks.cxx}, ${(100 * c.ticks.cxx / c.ticks.total).toFixed(1)} %), E9n ${n.ticks.total} (C++ ${n.ticks.cxx}, ${(100 * n.ticks.cxx / n.ticks.total).toFixed(1)} %), ratio ${(n.ticks.total / c.ticks.total).toFixed(2)}, gap ${gap}, C++ gap ${gc} (${(100 * gc / gap).toFixed(1)} % of the gap)`);
  out(`   E9n cage sequences: exact ${ke} (${(100 * ke / n.ticks.cxx).toFixed(1)} % of C++, ${(100 * ke / gap).toFixed(1)} % of the gap), shifted ${ks} (${(100 * ks / n.ticks.cxx).toFixed(1)} %, ${(100 * ks / gap).toFixed(1)} %); E9c cage ${cage(c.exact)}, E9c other-tls+other-check ${c.exact['other-tls'] + c.exact['other-check']}; E9n call-path ticks ${n.exact['cage-callpath']} on ${n.staticCount['cage-callpath']} instructions`);
  out(`   selected functions: E9c ${c.ticks.selectedFunctions} cover ${(100 * c.ticks.selectedCovered / c.ticks.cxx).toFixed(1)} %, E9n ${n.ticks.selectedFunctions} cover ${(100 * n.ticks.selectedCovered / n.ticks.cxx).toFixed(1)} %`);
  const cm = new Map(c.functions.map((f) => [f.name, f])), nm = new Map(n.functions.map((f) => [f.name, f]));
  for (const want of ['Map::EquivalentToForTransition', 'PrototypeIterator::Advance', 'MapUpdater::FindTargetMap', 'JSObject::SetPrototype(', 'MapUpdater::FindRootMap', 'JSObject::MigrateToMap', 'MigrateFastToFast', 'absl::Mutex::Lock', 'absl::Mutex::Unlock', 'JSObject::AddDataElement', 'Object::AddDataProperty', 'Relaxed_Load_Map_Word', 'LookupIterator::LookupIterator(']) {
    const kc = [...cm.keys()].find((k) => k.includes(want)), kn = [...nm.keys()].find((k) => k.includes(want));
    if (!kc && !kn) continue;
    const fn = kn ? nm.get(kn) : null;
    out(`   ${want.padEnd(32)} E9c ${kc ? cm.get(kc).ticks : '-'} | E9n ${fn ? fn.ticks : '-'} cage ${fn ? `${fn.cageShifted} to ${fn.cageExact}` : '-'}${kc && fn ? ` = ${(100 * Math.min(fn.cageShifted, fn.cageExact) / (fn.ticks - cm.get(kc).ticks)).toFixed(0)} to ${(100 * Math.max(fn.cageShifted, fn.cageExact) / (fn.ticks - cm.get(kc).ticks)).toFixed(0)} % of its gap` : ''}`);
  }
}

out('\n== 7. Static code of hot functions (dis/dis-<c|n>-*.txt): instructions and %fs reads');
for (const f of readdirSync('dis').filter((f) => f.startsWith('dis-c-')).sort()) {
  const g = f.replace('dis-c-', 'dis-n-'); const count = (p) => { const t = readFileSync(`dis/${p}`, 'utf8'); return [(t.match(/^ +[0-9a-f]+:\t/gm) ?? []).length, (t.match(/%fs:/g) ?? []).length]; };
  const [ic, fc] = count(f), [inn, fn] = existsSync(`dis/${g}`) ? count(g) : ['-', '-'];
  out(`${f.slice(6, 70).padEnd(64)} E9c ${ic} instructions, ${fc} %fs | E9n ${inn} instructions, ${fn} %fs`);
}
