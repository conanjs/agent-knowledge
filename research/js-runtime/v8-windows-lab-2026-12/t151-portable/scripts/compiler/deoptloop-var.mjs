// Run: node deoptloop-var.mjs   (deopts per phase for other site kinds, shape builders and phase lengths)
import { spawnSync } from 'node:child_process'; import { fileURLToPath } from 'node:url';
const sites = {
  load:      new Function('return function probe(o) { return o.x; }')(),
  store:     new Function('return function probe(o, v) { o.x = v; return v; }')(),
  twoLoads:  new Function('return function probe(o) { return o.x + o.z; }')(),
  methodCall: new Function('return function probe(o) { return o.m(); }')(),
};
if (process.argv[2] === 'child') {
  const [siteName, builder, perPhase] = process.argv.slice(3);
  const probe = sites[siteName];
  const shapes = [];
  for (let k = 0; k < 8; k++) {
    let o;
    if (builder === 'firstKey') { o = {}; o['p' + k] = 0; o.x = k; o.z = 1; o.m = function () { return k; }; }
    else if (builder === 'order') { // same keys, 8 different insertion orders
      const keys = ['x', 'z', 'm', 'a', 'b']; o = {};
      const rot = [...keys.slice(k % 5), ...keys.slice(0, k % 5)]; if (k >= 5) rot.reverse();
      for (const key of rot) o[key] = key === 'm' ? function () { return 1; } : k;
    } else { // classes
      o = new (new Function(`return class C${k} { constructor() { this.x = ${k}; this.z = 1; } m() { return ${k}; } }`)())();
    }
    shapes.push(o);
  }
  let s = 0;
  for (let k = 1; k <= 8; k++) {
    console.log(`phase ${k}`);
    for (let i = 0; i < Number(perPhase); i++) s += probe(shapes[i % k], 1) | 0;
  }
} else {
  for (const site of Object.keys(sites)) for (const builder of ['firstKey', 'order', 'classes']) for (const perPhase of ['20000', '3000']) {
    const r = spawnSync(process.execPath, ['--single-threaded', '--trace-deopt', fileURLToPath(import.meta.url), 'child', site, builder, perPhase], { encoding: 'utf8' });
    const perP = Array(9).fill(0); let ph = 0;
    for (const l of r.stdout.split(/\r?\n/)) {
      const m = l.match(/^phase (\d)/); if (m) { ph = Number(m[1]); continue; }
      if (/bailout \(/.test(l) && /JSFunction probe/.test(l)) perP[ph]++;
    }
    console.log(`${site.padEnd(10)} ${builder.padEnd(8)} ${perPhase.padStart(5)} calls/phase  deopts in phases 1..8: ${perP.slice(1).join(' ')}`);
  }
}
