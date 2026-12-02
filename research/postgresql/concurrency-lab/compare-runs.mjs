// Compares two output folders of the concurrency lab, scenario by scenario, after removing what is expected to
// differ: times, durations, pids, transaction ids, version build strings (Debian and Windows builds).
// usage: node compare-runs.mjs out out-amd64 > out-amd64/compare-with-arm64.txt
//        node compare-runs.mjs out-amd64 out-win64 > out-win64/compare-with-amd64.txt
// For locks-<v>.txt the first folder takes the four scenarios of locks2-<v>.txt when it has them (the arm64
// re-run after a script fix). Difference lines are labelled with the two folder names.
import fs from 'node:fs';
import path from 'node:path';

const [macDir, winDir] = process.argv.slice(2);
const [left, right] = [path.basename(macDir), path.basename(winDir)];
const norm = (l) => l
  .replace(/^\[\d+\.\d+(→\d+\.\d+)?\]/, '[t]')
  .replace(/\(\d+\.\d+s\)\s*$/, '(Ns)')
  .replace(/PostgreSQL \d+\.\d+( \(Debian [^)]*\))?( on [^,]+)?, compiled by [^"]*/g, 'PostgreSQL V')
  .replace(/\bpid=\d+/g, 'pid=P')
  .replace(/\b(S\d|T\d|A|B|C|H|W)=\d+/g, '$1=P')
  .replace(/"(pid|w_pid|backend_pid|pg_backend_pid|blocked_pid|blocking_pid|waiter|holder)":\d+/g, '"$1":P')
  .replace(/"(blocked_by|pg_blocking_pids)":"?\{[\d,]*\}"?/g, '"$1":{P}')
  .replace(/\[\d+(,\d+)*\]/g, (m) => (/^\[\d{3,}(,\d{3,})*\]$/.test(m) ? '[P]' : m))
  .replace(/\b[Pp]rocess(es)? \d+(, \d+)*/g, 'process P')
  .replace(/\bWait queue: [\d, ]*\./g, 'Wait queue: Q.')
  .replace(/\btransaction \d+/g, 'transaction X')
  .replace(/"(xid|transactionid|txid_current|backend_xid|backend_xmin|xmin|xmax|txid|pg_current_xact_id|virtualxid|virtualtransaction)":"?[\d/]+"?/g, '"$1":"X"')
  .replace(/\d+(\.\d+)? ?ms\b/g, 'N ms')
  .replace(/\b\d+\.\d+ s\b/g, 'N s');

function blocks(file) {
  const out = new Map();
  if (!fs.existsSync(file)) return out;
  let name = '(head)';
  for (const raw of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
    const m = raw.match(/^### (.+) \[PostgreSQL \d+\]$/);
    if (m) { name = m[1]; out.set(name, []); continue; }
    if (!out.has(name)) out.set(name, []);
    if (raw.trim()) out.get(name).push(norm(raw));
  }
  return out;
}

let same = 0, diff = 0, orderOnly = 0, noticeOnly = 0;
const files = fs.readdirSync(winDir).filter((f) => /^(tx|locks|patterns|advisory|verify2|extra|artifact|cidx|driver|2pc)-\d+\.txt$/.test(f)).sort();
for (const f of files) {
  const mac = blocks(path.join(macDir, f));
  if (f.startsWith('locks-')) {
    for (const [k, v] of blocks(path.join(macDir, f.replace('locks-', 'locks2-')))) mac.set(k, v);
  }
  const win = blocks(path.join(winDir, f));
  for (const name of new Set([...mac.keys(), ...win.keys()])) {
    const a = mac.get(name) ?? [`(missing in ${left})`];
    const b = win.get(name) ?? [`(missing in ${right})`];
    if (a.join('\n') === b.join('\n')) { same++; continue; }
    const drop = (xs) => xs.filter((l) => !/NOTICE (table|index) "[^"]+" does not exist, skipping/.test(l));
    if (drop(a).join('\n') === drop(b).join('\n')) { noticeOnly++; console.log(`\n=== ${f} :: ${name} (only a DROP ... IF EXISTS notice differs)`); continue; }
    if ([...drop(a)].sort().join('\n') === [...drop(b)].sort().join('\n')) { orderOnly++; console.log(`\n=== ${f} :: ${name} (same lines, order of lines differs)`); continue; }
    diff++;
    console.log(`\n=== ${f} :: ${name}`);
    const n = Math.max(a.length, b.length);
    for (let i = 0; i < n; i++) {
      if (a[i] !== b[i]) { console.log(`  ${left}[${i}] ${a[i] ?? '(none)'}`); console.log(`  ${right}[${i}] ${b[i] ?? '(none)'}`); }
    }
  }
}
console.log(`\nscenario blocks identical after normalisation: ${same}; only a DROP IF EXISTS notice differs: ${noticeOnly}; same lines in another order: ${orderOnly}; content differs: ${diff}`);
