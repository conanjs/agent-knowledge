// summary.mjs (T-188): re-derives every number the docs quote from this lab's raw files: run-log.csv and runs/*.txt
// (the runner's outputs: perf stat CSV lines and rec.sh's sample and throttle counts) and ann/*.json (annotate-perf.mjs
// on the perf script text exports). With a T-152 folder as second argument it also re-derives T-152's shares and
// counters from T-152's raw files, to set them side by side.
// Run (from the lab folder): node scripts/summary.mjs . [<unpacked T-152 out.tar.gz folder>] > summary.txt
import { readFileSync, readdirSync, existsSync } from 'node:fs';
const [dir = '.', t152] = process.argv.slice(2);
const rd = (f) => readFileSync(`${dir}/${f}`, 'utf8').replace(/\r/g, '');
const J = (f) => JSON.parse(rd(f));
const out = (s = '') => console.log(s);
const f1 = (v) => v.toFixed(1), pc = (a, b) => (100 * a / b).toFixed(1);
const rng = (a, d = 1) => { const s = [...a].sort((x, y) => x - y); return s[0].toFixed(d) === s.at(-1).toFixed(d) ? s[0].toFixed(d) : `${s[0].toFixed(d)} to ${s.at(-1).toFixed(d)}`; };
const med = (a) => [...a].sort((x, y) => x - y)[a.length >> 1];
const CASES = [['literal', '`__proto__` literal', 1, 8], ['spo', '`Object.setPrototypeOf`', 1, 8], ['slice', '`a.slice()` with the patch', 1, 101]];
const R = [1, 2, 3], B = ['c', 'n'];
const isCage = (k) => k.startsWith('cage-');
const cage = (o) => Object.entries(o).filter(([k]) => isCage(k)).reduce((a, [, v]) => a + v, 0);

out('== 1. Runs (run-log.csv, main jobs)');
const rows = rd('run-log.csv').split('\n').slice(1).filter(Boolean).map((l) => { const f = l.split(','); return { start: f[0], utc: f[1], label: f[2], b: f[3], cpu: +f[4], s1: +f[5], s2: +f[6], quiet: f[7], tries: +f[8], waited: +f[9], exit: f[10], wall: +f[11] }; });
const isFe = (r) => /^cnt-[cd]-/.test(r.label);
const all = rows.filter((r) => !r.label.startsWith('smoke'));
for (const [name, grp] of [['main jobs (jobs-main.txt)', all.filter((r) => !isFe(r))], ['front-end counter jobs (jobs-fe.txt)', all.filter(isFe)], ['all jobs', all]]) {
  if (!grp.length) continue;
  const cpus = grp.map((r) => r.cpu);
  out(`${name}: ${grp.length}, first start ${grp[0].start} (UTC ${grp[0].utc}), last start ${grp.at(-1).start} (UTC ${grp.at(-1).utc}), last wall ${grp.at(-1).wall} ms`);
  out(`   gate (mean of two 1-second samples): ${rng(cpus)} %, median ${med(cpus)} %; single samples ${rng(grp.flatMap((r) => [r.s1, r.s2]))} %; quiet on the first try ${grp.filter((r) => r.quiet === 'True' && r.tries === 1).length}, not quiet ${grp.filter((r) => r.quiet !== 'True').length}, waited longest ${Math.max(...grp.map((r) => r.waited))} s; exit not 0: ${grp.filter((r) => r.exit !== '0').length}`);
}
const main = all;
for (const [k, re] of [['rec', /^rec-/], ['lbr', /^lbr-/], ['cnt a, b', /^cnt-[ab]-/], ['cnt c, d', /^cnt-[cd]-/]]) { const rs = main.filter((r) => re.test(r.label)); if (rs.length) out(`  ${k}: ${rs.length} jobs, gate ${rng(rs.map((r) => r.cpu))} %`); }
const smoke = rows.filter((r) => r.label.startsWith('smoke'));
if (smoke.length) out(`smoke jobs: ${smoke.length}, ${smoke[0].start} to ${smoke.at(-1).start}, gate ${rng(smoke.map((r) => r.cpu))} %, exit not 0: ${smoke.filter((r) => r.exit !== '0').length}`);

out('\n== 2. perf record jobs (runs/rec-*, runs/lbr-*: rec.sh lines)');
const body = (f) => rd(`runs/${f}.txt`);
for (const k of ['rec', 'lbr']) {
  const st = [];
  for (const [cs] of CASES) for (const r of R) for (const b of B) {
    const t = body(`${k}-${cs}-${b}-r${r}`);
    const samples = +(/SAMPLE events:\s+(\d+)/.exec(t)?.[1] ?? NaN), thr = +(/THROTTLE events:\s+(\d+)/.exec(t)?.[1] ?? 0), lost = /LOST/.test(t);
    const before = +/max_sample_rate before: (\d+)/.exec(t)[1], after = +/max_sample_rate after: (\d+)/.exec(t)[1];
    st.push({ cs, b, r, samples, thr, lost, before, after });
  }
  out(`${k}: samples per run ${rng(st.map((x) => x.samples), 0)}; runs with THROTTLE events ${st.filter((x) => x.thr > 0).length} (largest ${Math.max(...st.map((x) => x.thr))}); runs with LOST records ${st.filter((x) => x.lost).length}; perf_event_max_sample_rate before ${rng(st.map((x) => x.before), 0)}, after ${rng(st.map((x) => x.after), 0)}`);
  for (const [cs] of CASES) out(`  ${cs}: E9c ${st.filter((x) => x.cs === cs && x.b === 'c').map((x) => x.samples).join('/')}, E9n ${st.filter((x) => x.cs === cs && x.b === 'n').map((x) => x.samples).join('/')} samples (rounds 1/2/3)`);
}

out('\n== 3. Counters (runs/cnt-*): long run minus short run, per object or element (7,000,000), median of 3 rounds');
const cnt = (f) => { const o = {}; for (const m of body(f).matchAll(/^([0-9.]+),[^,]*,([a-z0-9_.-]+)(?::u)?,(\d+),([0-9.]+)/gm)) { o[m[2]] = +m[1]; o[`${m[2]}%`] = +m[4]; } return o; };
const NOBJ = 7e6; const CNT = {}; let minRun = 100;
for (const [cs, , s, l] of CASES) for (const b of B) {
  const sets = existsSync(`${dir}/runs/cnt-c-${cs}-${s}-${b}-r1.txt`) ? ['a', 'b', 'c', 'd'] : ['a', 'b'];
  const per = R.map((r) => { const o = {}; for (const set of sets) { const x = cnt(`cnt-${set}-${cs}-${s}-${b}-r${r}`), y = cnt(`cnt-${set}-${cs}-${l}-${b}-r${r}`);
    for (const k of Object.keys(y)) { if (k.endsWith('%')) { minRun = Math.min(minRun, x[k], y[k]); continue; } o[`${set}.${k}`] = (y[k] - x[k]) / NOBJ; } } return o; });
  const m = {}; for (const k of Object.keys(per[0])) m[k] = med(per.map((x) => x[k]));
  m.rounds = per; CNT[`${cs}-${b}`] = m;
}
out(`smallest share of a run a counter was counting (100 = no multiplexing): ${minRun}`);
const tdl = (m) => { const S = 4 * m['b.cycles']; const fe = m['b.idq_uops_not_delivered.core'], ret = m['b.uops_retired.retire_slots'], bs = m['b.uops_issued.any'] - ret + 4 * m['b.int_misc.recovery_cycles']; return { fe, ret, bs, be: S - fe - ret - bs, S }; };
for (const [cs, name] of CASES) {
  const c = CNT[`${cs}-c`], n = CNT[`${cs}-n`];
  for (const [b, m] of [['c', c], ['n', n]]) {
    const t = tdl(m);
    out(`${cs} E9${b}: cycles ${f1(m['a.cycles'])} (rounds ${m.rounds.map((x) => x['a.cycles'].toFixed(0)).join('/')}), instructions ${m['a.instructions'].toFixed(0)} (${m.rounds.map((x) => x['a.instructions'].toFixed(0)).join('/')}), branches ${m['a.branches'].toFixed(0)}, branch misses ${m['a.branch-misses'].toFixed(3)}, task-clock ${(m['a.task-clock'] * 1e6).toFixed(1)} ns, IPC ${(m['a.instructions'] / m['a.cycles']).toFixed(2)}, GHz ${(m['a.cycles'] / (m['a.task-clock'] * 1e6)).toFixed(2)}; stalls_total ${m['a.cycle_activity.stalls_total'].toFixed(1)}, stalls_mem_any ${m['a.cycle_activity.stalls_mem_any'].toFixed(1)}`);
    out(`   set b: cycles ${m['b.cycles'].toFixed(0)}, uops issued ${m['b.uops_issued.any'].toFixed(0)}, retire slots ${m['b.uops_retired.retire_slots'].toFixed(0)}, not delivered ${m['b.idq_uops_not_delivered.core'].toFixed(0)}, recovery cycles ${m['b.int_misc.recovery_cycles'].toFixed(2)}; top-down level 1 (share of 4 x cycles): frontend ${pc(t.fe, t.S)} %, bad speculation ${pc(t.bs, t.S)} %, retiring ${pc(t.ret, t.S)} %, backend ${pc(t.be, t.S)} %`);
  }
  const d = (k) => n[k] - c[k];
  const tc = tdl(c), tn = tdl(n);
  out(`${cs} E9n vs E9c: cycles +${d('a.cycles').toFixed(0)} (+${pc(d('a.cycles'), c['a.cycles'])} %), instructions +${d('a.instructions').toFixed(0)} (+${pc(d('a.instructions'), c['a.instructions'])} %), branches +${d('a.branches').toFixed(0)} (+${pc(d('a.branches'), c['a.branches'])} %), time +${(d('a.task-clock') * 1e6).toFixed(1)} ns; extra instructions at E9c's IPC = ${pc(d('a.instructions') / (c['a.instructions'] / c['a.cycles']), d('a.cycles'))} % of the extra cycles`);
  out(`   stall cycles: stalls_total +${d('a.cycle_activity.stalls_total').toFixed(1)} = ${pc(d('a.cycle_activity.stalls_total'), d('a.cycles'))} % of the extra cycles (E9c ${pc(c['a.cycle_activity.stalls_total'], c['a.cycles'])} % of its cycles, E9n ${pc(n['a.cycle_activity.stalls_total'], n['a.cycles'])} %); stalls_mem_any +${d('a.cycle_activity.stalls_mem_any').toFixed(1)} = ${pc(d('a.cycle_activity.stalls_mem_any'), d('a.cycles'))} %`);
  const dS = tn.S - tc.S;
  out(`   extra issue slots (4 per cycle, set b) ${dS.toFixed(0)}: retiring +${(tn.ret - tc.ret).toFixed(0)} (${pc(tn.ret - tc.ret, dS)} %), frontend +${(tn.fe - tc.fe).toFixed(0)} (${pc(tn.fe - tc.fe, dS)} %), bad speculation +${(tn.bs - tc.bs).toFixed(0)} (${pc(tn.bs - tc.bs, dS)} %), backend +${(tn.be - tc.be).toFixed(0)} (${pc(tn.be - tc.be, dS)} %)`);
  if ('c.cycles' in n) {
    const K = [['c.br_inst_retired.near_taken', 'taken branches'], ['c.idq.dsb_uops', 'uops from the uop cache (DSB)'], ['c.idq.mite_uops', 'uops from the legacy decoders (MITE)'], ['c.dsb2mite_switches.penalty_cycles', 'DSB-to-MITE switch penalty cycles'],
      ['d.icache_16b.ifdata_stall', 'instruction-cache stall cycles'], ['d.baclears.any', 'branch-target corrections (baclears)'], ['d.idq_uops_not_delivered.cycles_0_uops_deliv.core', 'cycles with no uop delivered'], ['d.idq.ms_uops', 'microcode uops']];
    out(`   sets c, d (front end), E9c -> E9n per object: ` + K.map(([k, t]) => `${t} ${c[k].toFixed(1)} -> ${n[k].toFixed(1)} (${n[k] - c[k] >= 0 ? '+' : ''}${(n[k] - c[k]).toFixed(1)})`).join('; '));
    out(`   rounds (E9n taken branches): ${n.rounds.map((x) => x['c.br_inst_retired.near_taken'].toFixed(1)).join('/')}; set c cycles E9c ${c['c.cycles'].toFixed(0)}, E9n ${n['c.cycles'].toFixed(0)}; set d cycles E9c ${c['d.cycles'].toFixed(0)}, E9n ${n['d.cycles'].toFixed(0)}`);
    const dsbC = c['c.idq.dsb_uops'] / (c['c.idq.dsb_uops'] + c['c.idq.mite_uops']), dsbN = n['c.idq.dsb_uops'] / (n['c.idq.dsb_uops'] + n['c.idq.mite_uops']);
    out(`   share of decoded uops from the uop cache: E9c ${pc(dsbC, 1)} %, E9n ${pc(dsbN, 1)} %; extra cycles with no uop delivered = ${pc(n['d.idq_uops_not_delivered.cycles_0_uops_deliv.core'] - c['d.idq_uops_not_delivered.cycles_0_uops_deliv.core'], n['d.cycles'] - c['d.cycles'])} % of set d's extra cycles`);
  }
}
if (t152) {
  out('\n   T-152 counters (perf/runs/a2-cnt-*, counters.py), re-derived the same way, for comparison:');
  const tc = (f) => Object.fromEntries([...readFileSync(`${t152}/perf/runs/${f}.txt`, 'utf8').match(/^# counters: .*$/m)[0].matchAll(/([a-z-]+)=([0-9.]+)/g)].map((m) => [m[1], +m[2]]));
  for (const [cs, , s, l] of CASES) {
    const m = {}; for (const b of B) { const per = R.map((r) => { const a = tc(`a2-cnt-${cs}-${s}-${b}-r${r}`), z = tc(`a2-cnt-${cs}-${l}-${b}-r${r}`); return { cyc: (z.cycles - a.cycles) / NOBJ, ins: (z.instructions - a.instructions) / NOBJ }; }); m[b] = { cyc: med(per.map((x) => x.cyc)), ins: med(per.map((x) => x.ins)) }; }
    out(`   ${cs}: cycles ${m.c.cyc.toFixed(0)} -> ${m.n.cyc.toFixed(0)} (+${pc(m.n.cyc - m.c.cyc, m.c.cyc)} %), instructions ${m.c.ins.toFixed(0)} -> ${m.n.ins.toFixed(0)} (+${pc(m.n.ins - m.c.ins, m.c.ins)} %)`);
  }
}

out('\n== 4. cycles:u samples on cage-base sequences (ann/<case>-<build>[-r<round>].json, from perf/rec-*.ip.txt)');
const SH = {};
for (const [cs, name] of CASES) {
  const c = J(`ann/${cs}-c.json`), n = J(`ann/${cs}-n.json`);
  const gap = n.ticks.total - c.ticks.total, gcx = n.ticks.cxx - c.ticks.cxx;
  const ke = cage(n.exact), ks = cage(n.shifted);
  const per = R.map((r) => { const cr = J(`ann/${cs}-c-r${r}.json`), nr = J(`ann/${cs}-n-r${r}.json`); const g = nr.ticks.total - cr.ticks.total;
    return { e: 100 * cage(nr.exact) / g, s: 100 * cage(nr.shifted) / g, ec: 100 * cage(nr.exact) / nr.ticks.cxx, sc: 100 * cage(nr.shifted) / nr.ticks.cxx, ratio: nr.ticks.total / cr.ticks.total, cxxGap: 100 * (nr.ticks.cxx - cr.ticks.cxx) / g, cc: cage(cr.exact) }; });
  SH[cs] = { c, n, gap, ke, ks, per };
  out(`${cs} (${name}): samples E9c ${c.ticks.total} (C++ ${c.ticks.cxx}, ${pc(c.ticks.cxx, c.ticks.total)} %), E9n ${n.ticks.total} (C++ ${n.ticks.cxx}, ${pc(n.ticks.cxx, n.ticks.total)} %), ratio ${(n.ticks.total / c.ticks.total).toFixed(2)} (rounds ${per.map((x) => x.ratio.toFixed(2)).join('/')}), gap ${gap}, C++ gap ${gcx} = ${pc(gcx, gap)} % of the gap (rounds ${per.map((x) => x.cxxGap.toFixed(1)).join('/')})`);
  out(`   E9n cage-base sequences: shifted ${ks} to exact ${ke} samples = ${pc(ks, n.ticks.cxx)} to ${pc(ke, n.ticks.cxx)} % of E9n's C++ samples, ${pc(ks, n.ticks.total)} to ${pc(ke, n.ticks.total)} % of all E9n samples, ${pc(ks, gap)} to ${pc(ke, gap)} % of the gap`);
  out(`   per round, share of that round's gap: exact ${per.map((x) => x.e.toFixed(1)).join('/')} (range ${rng(per.map((x) => x.e))}), shifted ${per.map((x) => x.s.toFixed(1)).join('/')} (range ${rng(per.map((x) => x.s))}); of E9n C++: exact ${rng(per.map((x) => x.ec))}, shifted ${rng(per.map((x) => x.sc))}; E9c control cage samples per round ${per.map((x) => x.cc).join('/')}`);
  out(`   E9n by class, exact: ${Object.entries(n.exact).filter(([k, v]) => isCage(k) && v).map(([k, v]) => `${k} ${v}`).join(', ')}`);
  out(`   E9n by class, shifted: ${Object.entries(n.shifted).filter(([k, v]) => isCage(k) && v).map(([k, v]) => `${k} ${v}`).join(', ')}`);
  out(`   cage-add: exact ${n.exact['cage-add']} (${pc(n.exact['cage-add'], gap)} % of the gap), shifted ${n.shifted['cage-add']} (${pc(n.shifted['cage-add'], gap)} %); check + stub + TLS read + setup + spill: exact ${ke - n.exact['cage-add'] - n.exact['cage-call']} (${pc(ke - n.exact['cage-add'] - n.exact['cage-call'], gap)} %), shifted ${ks - n.shifted['cage-add'] - n.shifted['cage-call']} (${pc(ks - n.shifted['cage-add'] - n.shifted['cage-call'], gap)} %); call path ${n.exact['cage-callpath']} samples on ${n.staticCount['cage-callpath']} instructions; E9c cage ${cage(c.exact)}, E9c other-tls+other-check ${c.exact['other-tls'] + c.exact['other-check']}`);
  out(`   selected functions: E9c ${c.ticks.selectedFunctions} cover ${pc(c.ticks.selectedCovered, c.ticks.cxx)} %, E9n ${n.ticks.selectedFunctions} cover ${pc(n.ticks.selectedCovered, n.ticks.cxx)} %`);
  // the rest of the gap, as compare.mjs splits it
  const cm = new Map(c.functions.map((f) => [f.name, f])), nm = new Map(n.functions.map((f) => [f.name, f]));
  const both = [...nm.keys()].filter((k) => cm.has(k)), onlyN = [...nm.keys()].filter((k) => !cm.has(k)), onlyC = [...cm.keys()].filter((k) => !nm.has(k));
  const sum = (a, g) => a.reduce((x, k) => x + g(k), 0);
  const bC = sum(both, (k) => cm.get(k).ticks), bN = sum(both, (k) => nm.get(k).ticks), bK = sum(both, (k) => nm.get(k).cageExact), bKs = sum(both, (k) => nm.get(k).cageShifted);
  const oN = sum(onlyN, (k) => nm.get(k).ticks), oC = sum(onlyC, (k) => cm.get(k).ticks), oNk = sum(onlyN, (k) => nm.get(k).cageExact);
  const unN = n.ticks.cxx - n.ticks.selectedCovered, unC = c.ticks.cxx - c.ticks.selectedCovered, ncN = n.ticks.total - n.ticks.cxx, ncC = c.ticks.total - c.ticks.cxx;
  out(`   rest of the gap: functions selected in both builds ${both.length}: E9c ${bC}, E9n ${bN}, difference ${bN - bC} (${pc(bN - bC, gap)} % of the gap), of which cage ${bKs} to ${bK}, other instructions ${bN - bK - bC} to ${bN - bKs - bC} (${pc(bN - bK - bC, gap)} to ${pc(bN - bKs - bC, gap)} % of the gap); E9n-only functions ${onlyN.length}: ${oN} (cage ${oNk}); E9c-only ${onlyC.length}: ${oC}; net ${oN - oC} (${pc(oN - oC, gap)} %); C++ outside the selections ${unC} -> ${unN} (${pc(unN - unC, gap)} %); not C++ ${ncC} -> ${ncN} (${pc(ncN - ncC, gap)} %)`);
  out('   per function (E9c -> E9n samples, cage on E9n shifted to exact, as a share of the function\'s increase):');
  for (const f of [...n.functions].sort((a, b) => b.ticks - a.ticks).slice(0, 14)) {
    const cf = cm.get(f.name); const inc = f.ticks - (cf?.ticks ?? 0);
    out(`     ${String(cf?.ticks ?? '-').padStart(6)} -> ${String(f.ticks).padStart(6)}  cage ${String(f.cageShifted).padStart(5)} to ${String(f.cageExact).padStart(5)}${cf && inc > 0 ? ` = ${pc(Math.min(f.cageShifted, f.cageExact), inc)} to ${pc(Math.max(f.cageShifted, f.cageExact), inc)} % of +${inc}` : ''}  ${f.name.replace(/\(anonymous namespace\)/g, '{anon}').replace(/\(.*$/, '').slice(0, 90)}`);
  }
}
if (t152) {
  const fx = `${dir}/t152-recheck/fixed`;
  if (existsSync(`${fx}/literal-n.json`)) {
    out('\n   T-152 recheck (t152-recheck/fixed/<case>-<build>.json: T-152\'s annotate.mjs with T-188\'s stub fix, on T-152\'s --prof logs):');
    for (const [cs] of CASES) {
      const o = JSON.parse(readFileSync(`${t152}/perf/ann/${cs}-n.json`, 'utf8')), c = JSON.parse(readFileSync(`${fx}/${cs}-c.json`, 'utf8')), n = JSON.parse(readFileSync(`${fx}/${cs}-n.json`, 'utf8')); const g = n.ticks.total - c.ticks.total;
      out(`   ${cs}: cage shifted ${cage(n.shifted)} to exact ${cage(n.exact)} = ${pc(cage(n.shifted), g)} to ${pc(cage(n.exact), g)} % of the gap ${g} (was ${pc(cage(o.shifted), g)} to ${pc(cage(o.exact), g)} %), ${pc(cage(n.shifted), n.ticks.cxx)} to ${pc(cage(n.exact), n.ticks.cxx)} % of E9n C++ (was ${pc(cage(o.shifted), n.ticks.cxx)} to ${pc(cage(o.exact), n.ticks.cxx)} %); cage-stub exact ${n.exact['cage-stub']} (was ${o.exact['cage-stub']}), shifted ${n.shifted['cage-stub']} (was ${o.shifted['cage-stub']}); cage-add exact ${n.exact['cage-add']} (${pc(n.exact['cage-add'], g)} %), shifted ${n.shifted['cage-add']} (${pc(n.shifted['cage-add'], g)} %)`);
      if (cs === 'literal') { const cm = new Map(c.functions.map((f) => [f.name, f])), om = new Map(o.functions.map((f) => [f.name, f]));
        for (const f of [...n.functions].sort((a, b) => b.ticks - a.ticks).slice(0, 8)) { const cf = cm.get(f.name), of = om.get(f.name); const inc = f.ticks - (cf?.ticks ?? 0); if (!cf || inc <= 0) continue;
          out(`      ${cf.ticks} -> ${f.ticks}  cage ${pc(Math.min(f.cageShifted, f.cageExact), inc)} to ${pc(Math.max(f.cageShifted, f.cageExact), inc)} % of +${inc} (was ${pc(Math.min(of.cageShifted, of.cageExact), inc)} to ${pc(Math.max(of.cageShifted, of.cageExact), inc)} %)  ${f.name.replace(/\(.*$/, '').slice(0, 70)}`); } }
    }
  }
  out('\n   T-152 (perf/ann/<case>-<build>.json, --prof ticks every 250 microseconds), re-derived the same way:');
  for (const [cs] of CASES) { const c = JSON.parse(readFileSync(`${t152}/perf/ann/${cs}-c.json`, 'utf8')), n = JSON.parse(readFileSync(`${t152}/perf/ann/${cs}-n.json`, 'utf8')); const g = n.ticks.total - c.ticks.total;
    out(`   ${cs}: ticks E9c ${c.ticks.total}, E9n ${n.ticks.total}, gap ${g}; cage shifted ${cage(n.shifted)} to exact ${cage(n.exact)} = ${pc(cage(n.shifted), g)} to ${pc(cage(n.exact), g)} % of the gap, ${pc(cage(n.shifted), n.ticks.cxx)} to ${pc(cage(n.exact), n.ticks.cxx)} % of E9n C++; cage-add exact ${n.exact['cage-add']} (${pc(n.exact['cage-add'], g)} %), shifted ${n.shifted['cage-add']} (${pc(n.shifted['cage-add'], g)} %)`);
    const top = (x) => [...x.functions].sort((a, b) => b.ticks - a.ticks).slice(0, 5); const m = SH[cs].n;
    out(`      sample density, E9n: T-152 ${n.ticks.selectedCovered} ticks in the selected functions (3 profiles), five hottest ${top(n).map((f) => f.ticks).join('/')}; T-188 ${m.ticks.selectedCovered} samples (3 runs), five hottest ${top(m).map((f) => f.ticks).join('/')}`); }
}

out('\n== 5. LBR branch stacks (ann/lbr-<case>-<build>[-r<round>].json, from perf/lbr-*.brstack.txt): block cycles, no skid');
out('   Weighted by sample (lbr.w): each sample counts once and each block in its 32-entry window as its share of the');
out('   window\'s cycles; shares of time are means over the samples. "split" gives a block\'s cycles to its instructions by');
out('   count; "only" counts blocks made of cage-base instructions alone (the stubs); "any" counts every block holding one.');
out('   To a share of the gap: x E9n samples / gap samples of the same round\'s rec runs (section 4), or x E9n cycles /');
out('   (E9n - E9c cycles) per object from the counters (set a, section 3).');
for (const [cs, name] of CASES) {
  const C = J(`ann/lbr-${cs}-c.json`), N = J(`ann/lbr-${cs}-n.json`); const c = C.lbr, n = N.lbr, cw = c.w, nw = n.w; const sc = SH[cs];
  const ratioS = sc.n.ticks.total / sc.gap;
  const cycN = CNT[`${cs}-n`]['a.cycles'], cycC = CNT[`${cs}-c`]['a.cycles'], dCyc = cycN - cycC, ratioC = cycN / dCyc;
  const P = (v) => f1(100 * v);
  out(`${cs} (${name}): E9c ${c.samples} samples, ${c.blocks} blocks; E9n ${n.samples} samples, ${n.blocks} blocks`);
  out(`   share of time (weighted): C++ E9c ${P(cw.tCxx)} %, E9n ${P(nw.tCxx)} %; selected functions E9c ${P(cw.tSel)} %, E9n ${P(nw.tSel)} %; left out as not one straight line E9c ${P(cw.tInvalid)} %, E9n ${P(nw.tInvalid)} %`);
  out(`   E9n time on cage-base sequences: split ${P(nw.tCage)} %, only (stub blocks) ${P(nw.tPure)} %, any ${P(nw.tAny)} %; E9c control: split ${P(cw.tCage)} %, any ${P(cw.tAny)} %`);
  out(`   as a share of the gap (x ${ratioS.toFixed(2)}, rec samples): split ${P(nw.tCage * ratioS)} %, only ${P(nw.tPure * ratioS)} %, any ${P(nw.tAny * ratioS)} %; (x ${ratioC.toFixed(2)}, counters): split ${P(nw.tCage * ratioC)} %, only ${P(nw.tPure * ratioC)} %, any ${P(nw.tAny * ratioC)} %`);
  const per = R.map((r) => { const x = J(`ann/lbr-${cs}-n-r${r}.json`).lbr.w; const q = sc.per[r - 1].ratio; const rS = q / (q - 1); return { s: x.tCage, p: x.tPure, a: x.tAny, rS, ipc: x.ipcCage }; });
  out(`   per round (E9n): split ${per.map((x) => P(x.s)).join('/')} % of time, only ${per.map((x) => P(x.p)).join('/')}, any ${per.map((x) => P(x.a)).join('/')}; as a share of that round's gap (x the round's rec ratio ${per.map((x) => x.rS.toFixed(2)).join('/')}): split ${rng(per.map((x) => 100 * x.s * x.rS))} %, only ${rng(per.map((x) => 100 * x.p * x.rS))} %, any ${rng(per.map((x) => 100 * x.a * x.rS))} %`);
  out(`   by class (split; share of the gap with the counters' ratio): ${Object.entries(nw.tCls).filter(([k, v]) => isCage(k) && v).map(([k, v]) => `${k} ${P(v * ratioC)} %`).join(', ')}; add ${P(nw.tCls['cage-add'] * ratioC)} % against check + stub + TLS read ${P((nw.tCls['cage-check'] + nw.tCls['cage-stub'] + nw.tCls['cage-tls']) * ratioC)} %`);
  out(`   cycles per object (counters): E9c ${f1(cycC)}, E9n ${f1(cycN)}, extra ${f1(dCyc)}; on cage-base sequences split ${f1(nw.tCage * cycN)}, only ${f1(nw.tPure * cycN)}, any ${f1(nw.tAny * cycN)}`);
  const dIns = CNT[`${cs}-n`]['a.instructions'] - CNT[`${cs}-c`]['a.instructions'];
  out(`   instructions per cycle in the selected functions' blocks: E9c ${(cw.ipcAll / cw.tSel).toFixed(2)}, E9n ${(nw.ipcAll / nw.tSel).toFixed(2)} (counters, whole process: E9c ${(CNT[`${cs}-c`]['a.instructions'] / cycC).toFixed(2)}, E9n ${(CNT[`${cs}-n`]['a.instructions'] / cycN).toFixed(2)}); cage-base instructions ${nw.ipcCage.toFixed(3)} per cycle of all time (rounds ${per.map((x) => x.ipc.toFixed(3)).join('/')}) x ${f1(cycN)} cycles = about ${(nw.ipcCage * cycN).toFixed(0)} per object, against +${dIns.toFixed(0)} instructions per object E9n - E9c (${pc(nw.ipcCage * cycN, dIns)} %); by class per object: ${Object.entries(nw.ipc).filter(([k, v]) => isCage(k) && v).map(([k, v]) => `${k} ${(v * cycN).toFixed(0)}`).join(', ')}`);
  const cc = CNT[`${cs}-c`], cn = CNT[`${cs}-n`];
  if ('c.cycles' in cn) {
    const tbN = cn['c.br_inst_retired.near_taken'], tbC = cc['c.br_inst_retired.near_taken'], cyN = cn['c.cycles'];
    out(`   taken branches per cycle: LBR (weighted) E9c ${cw.br.toFixed(3)}, E9n ${nw.br.toFixed(3)}; counters (set c, per object) E9c ${(tbC / cc['c.cycles']).toFixed(3)}, E9n ${(tbN / cyN).toFixed(3)}; E9n taken branches ending in a cage-base instruction ${pc(nw.brCage, nw.br)} % of all (rounds ${R.map((r) => { const x = J(`ann/lbr-${cs}-n-r${r}.json`).lbr.w; return pc(x.brCage, x.br); }).join('/')}): ${Object.entries(nw.brCls).filter(([k, v]) => isCage(k) && v).map(([k, v]) => `${k} ${pc(v, nw.br)} %`).join(', ')}; x ${tbN.toFixed(1)} taken branches per object = about ${(tbN * nw.brCage / nw.br).toFixed(0)} per object, against +${(tbN - tbC).toFixed(1)} taken branches E9n - E9c (${pc(tbN * nw.brCage / nw.br, tbN - tbC)} %)`);
  }
  const ipcC = cc['a.instructions'] / cycC, ipcN = cn['a.instructions'] / cycN, kIns = nw.ipcCage * cycN;
  out(`   the cage-base instructions per object (${kIns.toFixed(0)}) at E9c's whole-process IPC (${ipcC.toFixed(2)}) take ${(kIns / ipcC).toFixed(1)} cycles = ${pc(kIns / ipcC, dCyc)} % of the extra cycles; at E9n's (${ipcN.toFixed(2)}) ${(kIns / ipcN).toFixed(1)} = ${pc(kIns / ipcN, dCyc)} %`);
  out(`   raw block-cycle sums, for comparison (biased toward windows of slow blocks): split ${pc(n.cageSplit, n.cycAll)} %, only ${pc(n.cagePure, n.cycAll)} %, any ${pc(n.cageAny, n.cycAll)} % of E9n block cycles; stub blocks ran ${n.cagePureRuns} times, ${(n.cagePure / Math.max(1, n.cagePureRuns)).toFixed(2)} cycles each; blocks holding call-path instructions ran ${n.callpathRuns} times; blocks left out as not one straight line ${n.invalidRuns} runs`);
  // per function and the split of the gap: share of time x the rec runs' samples (whole runs, as in section 4), so the
  // units are rec samples (500009 cycles each) and the gap is section 4's
  const totN = sc.n.ticks.total, totC = sc.c.ticks.total, gapS = sc.gap;
  const cf = new Map(C.functions.map((f) => [f.name, f]));
  out(`   per function (rec-sample units: share of time x ${totC} E9c and ${totN} E9n rec samples; E9c -> E9n, cage split / only / any of the E9n time in the function, cage split as a share of the function's increase):`);
  for (const f of [...N.functions].sort((a, b) => b.lbr.w.time - a.lbr.w.time).slice(0, 12)) {
    const F = f.lbr.w, g = cf.get(f.name); const yN = F.time * totN, yC = g ? g.lbr.w.time * totC : null, inc = yC === null ? null : yN - yC;
    out(`     ${(yC === null ? '-' : yC.toFixed(0)).padStart(6)} -> ${yN.toFixed(0).padStart(6)}  cage ${pc(F.tCage, F.time)} / ${pc(F.tPure, F.time)} / ${pc(F.tAny, F.time)} %${inc !== null && inc > 0 ? `; split ${(F.tCage * totN).toFixed(0)} of +${inc.toFixed(0)} = ${pc(F.tCage * totN, inc)} %` : ''}  ${f.name.replace(/\(anonymous namespace\)/g, '{anon}').replace(/\(.*$/, '').slice(0, 80)}`);
  }
  const nm = new Map(N.functions.map((f) => [f.name, f]));
  const both = [...nm.keys()].filter((k) => cf.has(k)), onlyN = [...nm.keys()].filter((k) => !cf.has(k)), onlyC = [...cf.keys()].filter((k) => !nm.has(k));
  const sm = (a, m, g) => a.reduce((x, k) => x + g(m.get(k)), 0);
  const bN = sm(both, nm, (f) => f.lbr.w.time) * totN, bC = sm(both, cf, (f) => f.lbr.w.time) * totC, bK = sm(both, nm, (f) => f.lbr.w.tCage) * totN;
  const oN = sm(onlyN, nm, (f) => f.lbr.w.time) * totN, oC = sm(onlyC, cf, (f) => f.lbr.w.time) * totC, oK = sm(onlyN, nm, (f) => f.lbr.w.tCage) * totN;
  const rN = (1 - nw.tSel) * totN, rC = (1 - cw.tSel) * totC;
  out(`   the gap of ${gapS} rec samples: functions selected in both builds ${both.length}: +${(bN - bC).toFixed(0)} (${pc(bN - bC, gapS)} %), of which cage split ${bK.toFixed(0)} (${pc(bK, gapS)} %) and other instructions ${(bN - bC - bK).toFixed(0)} (${pc(bN - bC - bK, gapS)} %); E9n-only functions ${onlyN.length}: ${oN.toFixed(0)} (cage ${oK.toFixed(0)}), E9c-only ${onlyC.length}: ${oC.toFixed(0)}, net ${(oN - oC).toFixed(0)} (${pc(oN - oC, gapS)} %); everything outside the selections ${rC.toFixed(0)} -> ${rN.toFixed(0)} (${pc(rN - rC, gapS)} %)`);
}
