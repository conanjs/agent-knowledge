// run-case.mjs <client command ...>: the native Windows equivalent of download-server/run-case.sh (tracker T-106, 2026-12-03).
// Run it with Node.js 24.22.1; that same Node.js binary runs the data server and the pinger, as in the containers:
//   1. download-server/server.mjs in the background (127.0.0.1 only): serves the bytes, writes the ports to %DLS_DIR%\ports.json;
//   2. download-server/pinger.mjs in the background: pings the client's cheap endpoint every 10 ms;
//   3. the client command in the foreground (windows/download-server/client.mjs in Node.js, Bun or Deno): prints its result line;
//   4. the pinger's summary line is appended to stdout after the client exits; the server is stopped; %DLS_DIR% is deleted.
// DLS_DIR is a fresh folder under %TEMP%; DLS_LAB is the lab folder (forward slashes, as the scripts build paths with "/").
// Example: node windows/tools/run-case.mjs node windows/download-server/client.mjs variant=fetch-ab size=256m
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const LAB = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'r1203-t106-dls-'));
const env = { ...process.env, DLS_DIR: DIR.replaceAll('\\', '/'), DLS_LAB: LAB.replaceAll('\\', '/') };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const out = (name) => fs.openSync(path.join(DIR, name), 'w');
const exited = (p) => new Promise((r) => { if (p.exitCode !== null) r(p.exitCode); else p.once('exit', (c) => r(c)); });
const [cmd, ...args] = process.argv.slice(2);
if (!cmd) { console.error('usage: node run-case.mjs <client command ...>'); process.exit(2); }

const server = spawn(process.execPath, [path.join(LAB, 'download-server', 'server.mjs')], { env, stdio: ['ignore', out('server.out'), out('server.err')], windowsHide: true });
for (let i = 0; !fs.existsSync(path.join(DIR, 'ports.json')); i++) {
  if (i > 600) { console.log('{"kind":"run-case","error":"server did not start"}'); server.kill(); process.exit(6); }
  await sleep(50);
}
const pinger = spawn(process.execPath, [path.join(LAB, 'download-server', 'pinger.mjs')], { env, stdio: ['ignore', out('pinger.out'), out('pinger.err')], windowsHide: true });
const client = spawn(cmd, args, { env, stdio: ['ignore', 'inherit', 'inherit'], windowsHide: true });
const rc = await exited(client);
// the pinger stops when the client answers phase 'end'; if the client failed, stop it after 15 s
const pingerDone = await Promise.race([exited(pinger), sleep(15000).then(() => 'timeout')]);
if (pingerDone === 'timeout') pinger.kill();
process.stdout.write(fs.readFileSync(path.join(DIR, 'pinger.out'), 'utf8'));
process.stderr.write(fs.readFileSync(path.join(DIR, 'pinger.err'), 'utf8') + fs.readFileSync(path.join(DIR, 'server.err'), 'utf8'));
server.kill();
await exited(server);
try { fs.rmSync(DIR, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 }); } catch { /* left in %TEMP% */ }
process.exit(rc ?? 1);
