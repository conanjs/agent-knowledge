// compare-perf.mjs (T-188): T-152's compare.mjs for annotate-perf.mjs cyc results; changed: the arguments (two JSON
// paths and a title, so single rounds compare too) and the header line. A "tick" below is one perf sample
// (cycles:u, one every 500,009 cycles).
// Run: node compare-perf.mjs <title> <c.json> <n.json> <nm-c.txt> <nm-n.txt>
// compare.mjs (T-152, phase A2): E9n minus E9c from the annotate.mjs results of one case.
import { readFileSync } from 'node:fs';
const [cs, cFile, nFile, nmC, nmN] = process.argv.slice(2);
const C = JSON.parse(readFileSync(cFile, 'utf8')), N = JSON.parse(readFileSync(nFile, 'utf8'));
const symbols = (f) => new Set(readFileSync(f, 'utf8').split('\n').map((l) => /^[0-9a-f]+ [0-9a-f]+ [tTwW] (.*)$/.exec(l)?.[1]).filter(Boolean));
const symC = symbols(nmC), symN = symbols(nmN);
const p = (a, b) => (100 * a / b).toFixed(1) + '%';
const isCage = (k) => k.startsWith('cage-');
const cage = (o) => Object.entries(o).filter(([k]) => isCage(k)).reduce((a, [, v]) => a + v, 0);
const gapAll = N.ticks.total - C.ticks.total, gapCxx = N.ticks.cxx - C.ticks.cxx;
console.log(`== ${cs} (perf record -e cycles:u -c 500009; E9c ${C.logs.length} and E9n ${N.logs.length} runs; a tick = one sample)`);
console.log(`ticks: E9c ${C.ticks.total}, E9n ${N.ticks.total} (ratio ${(N.ticks.total / C.ticks.total).toFixed(2)}), gap ${gapAll}`);
console.log(`C++ ticks (node binary, not builtins): E9c ${C.ticks.cxx}, E9n ${N.ticks.cxx}, gap ${gapCxx} = ${p(gapCxx, gapAll)} of the whole gap`);
console.log(`E9c control (no cage): cage-class ticks ${cage(C.exact)}; other thread_local checks and reads ${C.exact['other-check'] + C.exact['other-tls']} ticks`);
for (const mode of ['exact', 'shifted']) {
  const k = cage(N[mode]);
  console.log(`E9n cage-base sequences (${mode} pc): ${k} ticks = ${p(k, N.ticks.cxx)} of E9n C++ ticks, ${p(k, N.ticks.total)} of all E9n ticks, ${p(k, gapCxx)} of the C++ gap, ${p(k, gapAll)} of the whole gap`);
  console.log('   by class: ' + Object.entries(N[mode]).filter(([c, v]) => isCage(c) && v).map(([c, v]) => `${c} ${v}`).join(', '));
}
// gap decomposition: functions selected in both builds; functions selected in one build only (and whether the
// other build has the symbol at all: if not, it was inlined there); C++ outside the selections; everything else
const cm = new Map(C.functions.map((f) => [f.name, f])), nm = new Map(N.functions.map((f) => [f.name, f]));
const both = [...nm.keys()].filter((k) => cm.has(k));
const onlyN = [...nm.keys()].filter((k) => !cm.has(k)), onlyC = [...cm.keys()].filter((k) => !nm.has(k));
const sum = (arr, f) => arr.reduce((a, x) => a + f(x), 0);
const bothC = sum(both, (k) => cm.get(k).ticks), bothN = sum(both, (k) => nm.get(k).ticks);
const bothCage = sum(both, (k) => nm.get(k).cageExact), bothCageS = sum(both, (k) => nm.get(k).cageShifted);
const oN = sum(onlyN, (k) => nm.get(k).ticks), oC = sum(onlyC, (k) => cm.get(k).ticks);
const oNcage = sum(onlyN, (k) => nm.get(k).cageExact);
const unselN = N.ticks.cxx - N.ticks.selectedCovered, unselC = C.ticks.cxx - C.ticks.selectedCovered;
const nonCxxN = N.ticks.total - N.ticks.cxx, nonCxxC = C.ticks.total - C.ticks.cxx;
console.log(`\ngap decomposition (ticks, E9n minus E9c; whole gap ${gapAll}):`);
console.log(`  ${both.length} functions selected in both builds: E9c ${bothC}, E9n ${bothN}, difference ${bothN - bothC}: cage sequences ${bothCage} (shifted ${bothCageS}), other instructions ${bothN - bothCage - bothC} (shifted ${bothN - bothCageS - bothC})`);
console.log(`  selected in E9n only: ${onlyN.length} functions, ${oN} ticks (cage ${oNcage}); of them not a symbol in E9c (inlined there): ${onlyN.filter((k) => !symC.has(k)).map((k) => `${short(k)} ${nm.get(k).ticks}`).join('; ') || 'none'}`);
console.log(`  selected in E9c only: ${onlyC.length} functions, ${oC} ticks; of them not a symbol in E9n (inlined there): ${onlyC.filter((k) => !symN.has(k)).map((k) => `${short(k)} ${cm.get(k).ticks}`).join('; ') || 'none'}`);
console.log(`  C++ outside the selections: E9c ${unselC}, E9n ${unselN}, difference ${unselN - unselC}`);
console.log(`  not C++ (JIT code, builtins, shared libraries): E9c ${nonCxxC}, E9n ${nonCxxN}, difference ${nonCxxN - nonCxxC}`);
function short(name) { return name.replace(/\(anonymous namespace\)/g, '{anon}').replace(/\(.*$/, '').slice(0, 90); }
const stat = (f, pred) => Object.entries(f.staticCount).filter(([k]) => pred(k)).reduce((a, [, v]) => a + v, 0);
console.log(`\n${'E9c'.padStart(6)} ${'E9n'.padStart(6)} ${'n-c'.padStart(6)} ${'cage'.padStart(5)} ${'cage~'.padStart(5)} ${'nonc-c'.padStart(6)} | ${'insC'.padStart(5)} ${'insN'.padStart(5)} ${'cgN'.padStart(4)}  function`);
console.log('  (cage = E9n ticks on cage-base sequences at the sampled pc, cage~ = shifted one instruction back, nonc-c = E9n non-cage ticks minus E9c ticks;');
console.log('   insC, insN = instructions in the function, cgN = E9n cage-sequence instructions on the executed path, call paths excluded)');
const names = [...new Set([...cm.keys(), ...nm.keys()])].sort((a, b) => ((nm.get(b)?.ticks ?? 0) + (cm.get(b)?.ticks ?? 0)) - ((nm.get(a)?.ticks ?? 0) + (cm.get(a)?.ticks ?? 0)));
for (const name of names.slice(0, 28)) {
  const c = cm.get(name), n = nm.get(name);
  const ct = c?.ticks ?? 0, ntk = n?.ticks ?? 0, k = n?.cageExact ?? 0, ks = n?.cageShifted ?? 0;
  const insC = c ? c.instructions : symC.has(name) ? '?' : 'inl', insN = n ? n.instructions : symN.has(name) ? '?' : 'inl';
  const cg = n ? stat(n, (x) => isCage(x) && x !== 'cage-callpath') : '-';
  console.log(`${String(c ? ct : '-').padStart(6)} ${String(n ? ntk : '-').padStart(6)} ${String(ntk - ct).padStart(6)} ${String(k).padStart(5)} ${String(ks).padStart(5)} ${String(ntk - k - ct).padStart(6)} | ${String(insC).padStart(5)} ${String(insN).padStart(5)} ${String(cg).padStart(4)}  ${short(name)}`);
}
