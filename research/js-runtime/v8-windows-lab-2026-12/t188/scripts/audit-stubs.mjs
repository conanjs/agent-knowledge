// audit-stubs.mjs (T-188, 2026-12-04): lists the `jmp`s in annotate's full listings (*.dump.txt) that follow a
// cage-base instruction (cage-tls, cage-add, cage-setup, cage-spill; padding skipped) but are not classed
// `cage-stub`, and every `rest` instruction inside a block that holds a cage-stub jump; with their sample (or, for
// the LBR dumps, instruction-run) counts. Written after the coordinator found stub jumps classed `rest`.
// Run: node audit-stubs.mjs <dump.txt>...
import { readFileSync } from 'node:fs';
const CAGE = /^cage-(tls|add|setup|spill)$/;
for (const f of process.argv.slice(2)) {
  const fns = readFileSync(f, 'utf8').replace(/\r/g, '').split(/^== /m).filter(Boolean);
  let jmps = 0, stubs = 0, miss = 0, missN = 0, restIn = 0, restInN = 0; const list = [];
  for (const fn of fns) {
    const [name, ...lines] = fn.split('\n');
    const L = lines.map((l) => /^\s*(\d+)\s+(\S+)\s+([0-9a-f]+):\s+(\S+)\s*(.*)$/.exec(l)).filter(Boolean).map((m) => ({ n: +m[1], cls: m[2], a: m[3], mn: m[4], ops: m[5] }));
    const isPad = (x) => /^nop/.test(x.mn) || ['xchg', 'data16', 'cs'].includes(x.mn);
    for (let i = 0; i < L.length; i++) {
      if (!/^jmpq?$/.test(L[i].mn)) continue;
      let p = i - 1; while (p >= 0 && isPad(L[p])) p--;
      if (p < 0 || !CAGE.test(L[p].cls)) continue;
      jmps++;
      if (L[i].cls === 'cage-stub') { stubs++;
        // rest instructions in the same block (back to the previous jump, return or padding)
        for (let k = p; k >= 0 && !/^(j[a-z]+|retq?|callq?)$/.test(L[k].mn) && !isPad(L[k]); k--) if (L[k].cls === 'rest') { restIn++; restInN += L[k].n; list.push(`  rest in stub  ${L[k].a} ${L[k].mn} ${L[k].ops}  (${L[k].n})  ${name.slice(0, 60)}`); }
        continue; }
      miss++; missN += L[i].n;
      const ctx = L.slice(Math.max(0, p - 3), i + 1).map((x) => `${x.a} ${x.cls} ${x.mn} ${x.ops}`.trim()).join(' | ');
      list.push(`  miss ${L[i].a} ${L[i].cls} (${L[i].n})  ${name.slice(0, 60)}\n      ${ctx}`);
    }
  }
  console.log(`${f}: jmps after a cage-base instruction ${jmps}: cage-stub ${stubs}, other class ${miss} (count ${missN}); rest instructions inside stub blocks ${restIn} (count ${restInN})`);
  for (const l of list) console.log(l);
}
