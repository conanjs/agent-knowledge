// diagnostics_channel, TracingChannel and diagnostic report lab driver (T-128).
// Usage: node run-lab.mjs <label> [--work <dir>]. Uses the Node.js binary that runs it.
// Writes out/<label>/results.txt and copies every report file to out/<label>/reports/.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const LAB = path.dirname(fileURLToPath(import.meta.url));
const label = process.argv[2];
if (!label) throw new Error('usage: node run-lab.mjs <label> [--work <dir>]');
const wi = process.argv.indexOf('--work');
const WORK = wi > 0 ? path.resolve(process.argv[wi + 1]) : path.join(os.tmpdir(), `dc-lab-${label}`);
fs.rmSync(WORK, { recursive: true, force: true });
fs.cpSync(path.join(LAB, 'cases'), WORK, { recursive: true });
const outDir = path.join(LAB, 'out', label);
fs.rmSync(outDir, { recursive: true, force: true });
fs.mkdirSync(path.join(outDir, 'reports'), { recursive: true });

const norm = (s) => {
  let out = s;
  const forms = new Set([WORK, WORK.replace(/\\/g, '/'), WORK.replace(/\\/g, '\\\\'), fs.realpathSync(WORK)]);
  for (const f of [...forms]) forms.add(f[0].toLowerCase() + f.slice(1));
  for (const f of [...forms].sort((a, b) => b.length - a.length)) out = out.split(f).join('<WORK>');
  return out.split(process.execPath).join('<node>').replace(/\(node:\d+\)/g, '(node:<pid>)');
};
const lines = [`# diagnostics lab: ${label}\nnode ${process.version} | v8 ${process.versions.v8} | uv ${process.versions.uv} | undici ${process.versions.undici} | ${process.platform} ${process.arch} | ${os.release()}\nrun at ${new Date().toISOString()} (UTC)\n`];

function run(id, args) {
  const reportDir = path.join(WORK, 'reports', id);
  fs.mkdirSync(reportDir, { recursive: true });
  const full = args.map((a) => a.replace('<REPORTS>', reportDir));
  const r = spawnSync(process.execPath, full, { cwd: WORK, encoding: 'utf8', timeout: 120000, maxBuffer: 64 << 20 });
  let text = `## ${id}\n$ node ${args.join(' ')}\nexit: ${r.status}${r.signal ? ' signal ' + r.signal : ''}\n--- stdout\n${norm(r.stdout).trimEnd()}\n--- stderr\n${norm(r.stderr).trimEnd().split('\n').slice(0, 25).join('\n')}\n`;
  for (const f of fs.readdirSync(reportDir)) {
    const raw = fs.readFileSync(path.join(reportDir, f), 'utf8');
    fs.writeFileSync(path.join(outDir, 'reports', `${id}.json`), norm(raw));
    const j = JSON.parse(raw);
    const handles = {};
    for (const h of j.libuv) handles[h.type] = (handles[h.type] ?? 0) + 1;
    text += `--- report ${id}.json (summary)\n${JSON.stringify({
      reportVersion: j.header.reportVersion, event: j.header.event, trigger: j.header.trigger,
      javascriptStackMessage: j.javascriptStack?.message,
      javascriptHeap: { memoryLimit: j.javascriptHeap.memoryLimit, usedMemory: j.javascriptHeap.usedMemory, availableMemory: j.javascriptHeap.availableMemory },
      resourceUsage: { rss: j.resourceUsage.rss, constrained_memory: j.resourceUsage.constrained_memory, free_memory: j.resourceUsage.free_memory, total_memory: j.resourceUsage.total_memory },
      libuvHandleTypes: handles,
      activeTcp: j.libuv.filter((h) => h.type === 'tcp').map((h) => ({ is_active: h.is_active, localEndpoint: h.localEndpoint })),
      hasEnvironmentVariables: 'environmentVariables' in j, hasNetworkInterfaces: 'networkInterfaces' in j.header,
    }, null, 1)}\n`;
  }
  lines.push(text);
}

run('d01-http-lifecycle', ['http-lifecycle.js']);
run('d02-trace-order', ['trace-order.js']);
run('d03-late-subscriber', ['late-subscriber.js']);
run('d04-other-builtins', ['other-builtins.js']);
run('d05-report-uncaught-exception', ['--report-uncaught-exception', '--report-exclude-env', '--report-exclude-network', '--report-directory=<REPORTS>', 'crash.js']);
run('d06-report-fatal-heap-limit', ['--report-on-fatalerror', '--report-exclude-env', '--report-exclude-network', '--max-old-space-size=32', '--report-directory=<REPORTS>', 'oom.js']);
run('d07-uncaught-without-report-flag', ['--report-on-fatalerror', '--report-directory=<REPORTS>', 'crash.js']);
if (process.platform !== 'win32') runSignal();
run('d08-getReport-fields', ['--report-exclude-env', '--report-exclude-network', 'write-report.js']);

function runSignal() {
  // d09: --report-on-signal (default SIGUSR2) on a running process; not supported on Windows.
  const id = 'd09-report-on-signal';
  const dir = path.join(WORK, 'reports', id);
  fs.mkdirSync(dir, { recursive: true });
  const r = spawnSync('sh', ['-c', `${process.execPath} --report-on-signal --report-exclude-env --report-directory=${dir} signal.js & pid=$!; sleep 1; kill -USR2 $pid; sleep 1; kill $pid; wait $pid; echo "exit after SIGTERM: $?"`], { cwd: WORK, encoding: 'utf8' });
  let text = `## ${id}
$ node --report-on-signal --report-exclude-env --report-directory=<REPORTS> signal.js  (then kill -USR2, then kill)
--- stdout
${norm(r.stdout).trimEnd()}
--- stderr
${norm(r.stderr).trimEnd()}
`;
  for (const f of fs.readdirSync(dir)) {
    const raw = fs.readFileSync(path.join(dir, f), 'utf8');
    const j = JSON.parse(raw);
    fs.writeFileSync(path.join(outDir, 'reports', `${id}.json`), norm(raw));
    text += `--- report summary: event=${j.header.event} trigger=${j.header.trigger} javascriptStack.message=${j.javascriptStack?.message}
`;
  }
  lines.push(text);
}

fs.writeFileSync(path.join(outDir, 'results.txt'), lines.join('\n'));
console.log('wrote', path.relative(LAB, path.join(outDir, 'results.txt')));
