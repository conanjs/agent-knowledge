import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const childScript = path.join(__dirname, 'lab1-pem-child.mjs');
const WATCHDOG_MS = 1800;

function runCase({ name, api, tag, stdinMode, touchStdin = false }) {
  return new Promise((resolve) => {
    const stdio = stdinMode === 'ignore' ? ['ignore', 'pipe', 'pipe'] : ['pipe', 'pipe', 'pipe'];
    const t0 = Date.now();
    const childArgs = [childScript, `--api=${api}`, `--tag=${tag}`];
    if (touchStdin) childArgs.push('--touchStdin=true');
    const child = spawn(process.execPath, childArgs, { stdio });

    let stdout = '';
    let stderr = '';
    let timedOut = false;

    child.stdout.on('data', (d) => { stdout += d.toString(); });
    child.stderr.on('data', (d) => { stderr += d.toString(); });

    if (stdinMode === 'eof') {
      child.stdin.end();
    } else if (stdinMode === 'delayed-newline') {
      setTimeout(() => {
        if (!child.killed && child.exitCode === null) {
          child.stdin.write('dummy-passphrase\n');
          child.stdin.end();
        }
      }, 600);
    }

    const watchdog = setTimeout(() => {
      timedOut = true;
      child.kill('SIGKILL');
    }, WATCHDOG_MS);

    child.on('close', (code, signal) => {
      clearTimeout(watchdog);
      const elapsedMs = Date.now() - t0;
      resolve({
        name,
        node: process.version,
        platform: process.platform,
        api,
        tag,
        stdinMode,
        touchStdin,
        timedOut,
        exitCode: code,
        signal,
        elapsedMs,
        stdout: stdout.trim(),
        stderr: stderr.trim(),
      });
    });
  });
}

const cases = [
  { name: 'A1: createPublicKey PUBLIC KEY (idle pipe)', api: 'createPublicKey', tag: 'PUBLIC_KEY', stdinMode: 'idle-pipe' },
  { name: 'A2: createPublicKey RSA PUBLIC KEY (idle pipe)', api: 'createPublicKey', tag: 'RSA_PUBLIC_KEY', stdinMode: 'idle-pipe' },
  { name: 'A3: createPublicKey CERTIFICATE (idle pipe)', api: 'createPublicKey', tag: 'CERTIFICATE', stdinMode: 'idle-pipe' },
  { name: 'A4: crypto.verify async callback (idle pipe)', api: 'verify-async', tag: 'PUBLIC_KEY', stdinMode: 'idle-pipe' },
  { name: 'A5: Verify#verify sync (idle pipe)', api: 'Verify-instance', tag: 'PUBLIC_KEY', stdinMode: 'idle-pipe' },
  { name: 'A6: crypto.publicEncrypt (idle pipe)', api: 'publicEncrypt', tag: 'PUBLIC_KEY', stdinMode: 'idle-pipe' },
  { name: 'A7: crypto.publicDecrypt (idle pipe)', api: 'publicDecrypt', tag: 'PUBLIC_KEY', stdinMode: 'idle-pipe' },
  { name: 'A8: crypto.encapsulate async (idle pipe)', api: 'encapsulate-async', tag: 'PUBLIC_KEY', stdinMode: 'idle-pipe' },
  { name: 'B1: createPublicKey PUBLIC KEY (stdin=/dev/null ignore)', api: 'createPublicKey', tag: 'PUBLIC_KEY', stdinMode: 'ignore' },
  { name: 'B2: createPublicKey PUBLIC KEY (stdin closed EOF)', api: 'createPublicKey', tag: 'PUBLIC_KEY', stdinMode: 'eof' },
  { name: 'B3: createPublicKey PUBLIC KEY (idle pipe + process.stdin touched -> O_NONBLOCK on POSIX)', api: 'createPublicKey', tag: 'PUBLIC_KEY', stdinMode: 'idle-pipe', touchStdin: true },
  { name: 'C1: createPublicKey PUBLIC KEY (unblock after 600ms stdin write)', api: 'createPublicKey', tag: 'PUBLIC_KEY', stdinMode: 'delayed-newline' },
];

console.log(`=== Lab 1: CVE-2026-143948 PEM Public Key Blocking DoS ===`);
console.log(`Runtime: Node.js ${process.version} on ${process.platform}/${process.arch}`);
console.log(`Watchdog timeout: ${WATCHDOG_MS} ms\n`);

const results = [];
for (const c of cases) {
  const r = await runCase(c);
  results.push(r);
  const verdict = r.timedOut ? 'HUNG (KILLED BY WATCHDOG)' : `RETURNED (${r.elapsedMs}ms)`;
  console.log(`[${r.name}] -> ${verdict}`);
  console.log(`  exit=${r.exitCode} signal=${r.signal} elapsed=${r.elapsedMs}ms`);
  console.log(`  stdout: ${r.stdout.replace(/\n/g, ' | ')}`);
  console.log(`  stderr: ${JSON.stringify(r.stderr)}`);
}

console.log('\n=== JSON SUMMARY ===');
console.log(JSON.stringify(results, null, 2));
