#!/usr/bin/env node
// delay-proxy-check.mjs (tracker T-169): checks a running tools/delay-proxy.mjs before a condition's runs.
//   node tools/delay-proxy-check.mjs <proxyPort> <targetPort> <cond label>
// Starts a throwaway server on 127.0.0.1:<targetPort> (the port the proxy forwards to; nothing else may hold it), then:
//   1. RTT: 5 times, a TCP connect to the proxy plus a 1-byte request and a 1-byte reply (connect + reply, ms);
//   2. integrity: the server sends 32 MiB of random bytes through the proxy; the SHA-256 the client reads must equal the sent one.
// Prints one JSON line; exits 1 if the bytes differ.
import net from 'node:net';
import crypto from 'node:crypto';

const [proxyPort, targetPort] = process.argv.slice(2, 4).map(Number); const cond = process.argv[4] || '';
const BIG = crypto.randomBytes(32 * 1024 * 1024);
const sent = crypto.createHash('sha256').update(BIG).digest('hex');
const server = net.createServer((c) => c.once('data', (d) => { if (d[0] === 0x62) c.end(BIG); else c.end('y'); }));
await new Promise((r) => server.listen(targetPort, '127.0.0.1', r));
const rtt = [];
for (let i = 0; i < 5; i++) {
  rtt.push(await new Promise((ok) => {
    const t = performance.now(); const k = net.connect(proxyPort, '127.0.0.1', () => k.write('x'));
    k.once('data', () => { ok(+(performance.now() - t).toFixed(1)); k.destroy(); });
  }));
}
const big = await new Promise((ok) => {
  const t = performance.now(); const h = crypto.createHash('sha256'); let n = 0;
  const k = net.connect(proxyPort, '127.0.0.1', () => k.write('b'));
  k.on('data', (d) => { h.update(d); n += d.length; });
  k.on('end', () => ok({ bytes: n, ms: +(performance.now() - t).toFixed(1), same: h.digest('hex') === sent }));
});
server.close();
console.log(JSON.stringify({ kind: 'delay-proxy-check', cond, proxyPort, targetPort, connectPlusReplyMs: rtt,
  integrity32MiB: { bytes: big.bytes, sameSha256: big.same, ms: big.ms, MBps: Math.round(big.bytes / 1e6 / (big.ms / 1000)) },
  at: new Date().toISOString() }));
process.exit(big.same ? 0 : 1);
