// T-205: which child_process APIs publish on the child_process diagnostics channels (Node.js 24.22.1).
// Subscribes to every child_process channel the v24.22.1 source creates (lib/internal/child_process.js:68-69),
// plus three names no source creates (exec, execFile, fork tracing channels) as a negative control.
// Then calls each API in turn, waiting for each child to exit, and logs every message with the step that caused it.
const dc = require('node:diagnostics_channel');
const cp = require('node:child_process');
const path = require('node:path');
let step = '(none)';
const names = ['child_process',
  'tracing:child_process.spawn:start', 'tracing:child_process.spawn:end', 'tracing:child_process.spawn:error',
  'tracing:child_process.spawn:asyncStart', 'tracing:child_process.spawn:asyncEnd',
  'tracing:child_process.exec:start', 'tracing:child_process.execFile:start', 'tracing:child_process.fork:start'];
const counts = {};
for (const n of names) {
  dc.subscribe(n, (m) => {
    counts[step] = (counts[step] || 0) + 1;
    // The JS frames between the subscriber and this script: shows which public API called spawn.
    const frames = new Error().stack.split('\n').slice(2)
      .map((l) => l.trim().replace(/^at /, '').replace(/ \(.*\)$/, ''))
      .filter((f) => !f.startsWith('Channel.') && !f.startsWith('TracingChannel.') && !f.includes('diagnostics_channel'))
      .slice(0, 6);
    console.log(`  [${step}] ${n} {${Object.keys(m).join(',')}} spawnfile=${m.process && m.process.spawnfile} frames: ${frames.join(' < ')}`);
  });
}
const node = process.execPath;
const child = path.join(__dirname, 'fork-child.js');
function waitExit(c) { return new Promise((r) => c.on('exit', (code) => r(code))); }
async function main() {
  console.log(`node ${process.version} ${process.platform}/${process.arch}`);
  step = 'spawn'; console.log('--- spawn');
  console.log('  exit', await waitExit(cp.spawn(node, ['-e', '0'])));
  step = 'exec'; console.log('--- exec');
  console.log('  exit', await waitExit(cp.exec(`"${node}" -e 0`)));
  step = 'execFile'; console.log('--- execFile');
  console.log('  exit', await waitExit(cp.execFile(node, ['-e', '0'])));
  step = 'fork'; console.log('--- fork');
  console.log('  exit', await waitExit(cp.fork(child)));
  step = 'spawnSync'; console.log('--- spawnSync');
  console.log('  status', cp.spawnSync(node, ['-e', '0']).status);
  step = 'execSync'; console.log('--- execSync');
  cp.execSync(`"${node}" -e 0`); console.log('  returned');
  step = 'execFileSync'; console.log('--- execFileSync');
  cp.execFileSync(node, ['-e', '0']); console.log('  returned');
  step = '(done)';
  console.log('messages per step:', JSON.stringify(counts));
}
main();
