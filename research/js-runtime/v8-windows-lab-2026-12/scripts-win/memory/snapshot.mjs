// Startup snapshot: the same app started from source and from a snapshot blob built with --build-snapshot.
// Each row: one warm-up, then 9 fresh processes, wall time from spawn to exit; median printed.
import { execFileSync } from 'node:child_process';
import { writeFileSync, statSync } from 'node:fs';
console.log(`node ${process.version}, V8 ${process.versions.v8}, ${process.arch}`);
// The app's start-up work: build a table of the first 300,000 primes.
const init = `
function buildTable() {
  const primes = [];
  for (let n = 2; primes.length < 300000; n++) {
    let isPrime = true;
    for (const p of primes) { if (p * p > n) break; if (n % p === 0) { isPrime = false; break; } }
    if (isPrime) primes.push(n);
  }
  return primes;
}
function main(table) { process.stdout.write(String(table[table.length - 1])); }
`;
writeFileSync('D:/Company/labs-windows/js/tmp/plain.js', `${init}\nmain(buildTable());\n`);
writeFileSync('D:/Company/labs-windows/js/tmp/snap-entry.js', `${init}
const v8 = require('node:v8');
const table = buildTable();                         // runs once, while the snapshot is built
v8.startupSnapshot.setDeserializeMainFunction(() => main(table));
`);
execFileSync(process.execPath, ['--snapshot-blob', 'D:/Company/labs-windows/js/tmp/snap.blob', '--build-snapshot', 'D:/Company/labs-windows/js/tmp/snap-entry.js']);
console.log(`snapshot blob: ${(statSync('D:/Company/labs-windows/js/tmp/snap.blob').size / 2 ** 20).toFixed(1)} MiB`);
const wall = (args) => { const t0 = performance.now(); const out = execFileSync(process.execPath, args, { encoding: 'utf8' }); return [performance.now() - t0, out]; };
const median = (a) => a.sort((x, y) => x - y)[a.length >> 1];
for (const [label, args] of [['empty script (node -e 0)', ['-e', '0']], ['from source', ['D:/Company/labs-windows/js/tmp/plain.js']], ['from snapshot', ['--snapshot-blob', 'D:/Company/labs-windows/js/tmp/snap.blob']]]) {
  const [, out] = wall(args);
  const t = Array.from({ length: 9 }, () => wall(args)[0]);
  console.log(`${label.padEnd(25)} prints ${(out || '-').padEnd(8)} median ${median(t).toFixed(1).padStart(6)} ms  sorted runs [${t.map((x) => x.toFixed(1)).join(', ')}]`);
}
