// Runs a tiny script under three flag sets and prints, per function, the parse and compile
// events V8 logs with --log-function-events.
import { execFileSync } from 'node:child_process';
import { writeFileSync, readFileSync, rmSync } from 'node:fs';
console.log(`node ${process.version}, V8 ${process.versions.v8}, ${process.arch}`);
const lines = [
  'function plain() { return 1; }',
  'const wrapped = (function wrapped() { return 2; });',
  'function neverCalled() { return 3; }',
  'plain(); wrapped();',
];
writeFileSync('D:/Company/labs-windows/js/tmp/target.js', lines.join('\n'));
// The same file with the explicit compile hint magic comment as its first line.
writeFileSync('D:/Company/labs-windows/js/tmp/hinted.js', ['//# allFunctionsCalledOnLoad', ...lines].join('\n'));
for (const [flags, file] of [[[], 'target.js'], [['--max-lazy'], 'target.js'], [['--no-lazy'], 'target.js'], [[], 'hinted.js']]) {
  execFileSync(process.execPath, [...flags, '--log-function-events', '--logfile=D:/Company/labs-windows/js/tmp/fe.log', '--no-logfile-per-isolate', `D:/Company/labs-windows/js/tmp/${file}`]);
  const events = {};
  for (const line of readFileSync('D:/Company/labs-windows/js/tmp/fe.log', 'utf8').split('\n')) {
    const f = line.split(',');
    if (f[0] === 'function' && ['plain', 'wrapped', 'neverCalled'].includes(f[7])) (events[f[7]] ??= []).push(f[1]);
  }
  console.log(`${file}, flags: ${flags.join(' ') || '(default)'}`);
  for (const name of ['plain', 'wrapped', 'neverCalled']) console.log(`  ${name.padEnd(12)} ${events[name].join(' -> ')}`);
  rmSync('D:/Company/labs-windows/js/tmp/fe.log');
}
