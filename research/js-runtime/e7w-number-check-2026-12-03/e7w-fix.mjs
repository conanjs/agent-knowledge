import fs from 'node:fs';
const edits = [
  ['knowledge/js-runtime/v8-compiler-pipeline-deep-dive.md', "against W 24.22.1's 3.57 to 3.62 per run", "against W 24.22.1's 3.58 to 3.62 per run"],
  ['knowledge/js-runtime/v8-object-and-value-representation-deep-dive.md', '(W 24.22.1: 12.6 and 13.4 times, 6.58 to 6.82 ms)', '(W 24.22.1: 12.6 and 13.4 times, and 6.8 in the run whose fast read took 0.97 ms; 6.58 to 6.82 ms)'],
  ['knowledge/js-runtime/v8-object-and-value-representation-deep-dive.md', '(11.58 to 12.23 against 2.47 to 3.07 ms, 3.8 to 4.9 times)', '(11.58 to 12.23 against 2.47 to 3.07 ms, 3.8 to 5.0 times from the range ends, 4.0 to 4.7 per run)'],
  ['knowledge/js-runtime/v8-object-and-value-representation-deep-dive.md', '`push` 3.8 to 4.9 times slower than `new Array(n)` at 1 000 000 items on W 24.22.1 (11.58 to 12.23 against 2.47 to 3.07 ms)', '`push` 3.8 to 5.0 times slower than `new Array(n)` at 1 000 000 items on W 24.22.1 (11.58 to 12.23 against 2.47 to 3.07 ms, from the range ends; 4.0 to 4.7 per run)'],
  ['knowledge/javascript/best-practices/numbers-and-arrays.md', '3.8 to 4.9 on Windows x64', '3.8 to 5.0 on Windows x64'],
  ['knowledge/javascript/best-practices/numbers-and-arrays.md', '`push` 3.8 to 4.9 times', '`push` 3.8 to 5.0 times'],
  ['knowledge/javascript/best-practices/functions-and-optimization.md', 'below 20 % (4.2 to 15.4 %, median 7.9 %)', 'below 20 % (4.2 to 15.4 %, median 7.9 %, over all 87 runs; 4.4 to 14.3 %, median 7.9 %, over the 45 compiler-pipeline and engine-catalog runs this doc cites)'],
  ['knowledge/javascript/best-practices/measuring-performance.md', 'below 20 % (4.2 to 15.4 %, median 7.9 %)', 'below 20 % (4.2 to 15.4 %, median 7.9 %, over all 87 runs; 5.4 to 13.6 %, median 8.7 %, over the 15 compiler-pipeline runs behind JE-M1 and JE-M2)'],
];
for (const [f, a, b] of edits) {
  const s = fs.readFileSync(f, 'utf8');
  const n = s.split(a).length - 1;
  if (n !== 1) { console.log('SKIP', n, f, a.slice(0, 50)); continue; }
  fs.writeFileSync(f, s.replace(a, b)); console.log('ok', f.split('/').pop());
}
