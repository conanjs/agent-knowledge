// Lab 3d: CVE-2026-144276 — http.request({ protocol: 'https:', agent, checkServerIdentity })
// bypasses the per-request checkServerIdentity keep-alive/session reuse exemption that was only
// set inside https.request() prior to v24.24.0.
import http from 'node:http';
import https from 'node:https';
import { createCert } from './_x509.mjs';

console.log(`Node.js ${process.version}`);

const ca = createCert({ cn: 'Lab-CA', isCA: true });
const serverCert = createCert({ cn: 'localhost', issuer: ca, dnsNames: ['localhost'], ipAddresses: ['127.0.0.1'] });

const server = https.createServer({
  key: serverCert.key,
  cert: serverCert.cert,
}, (req, res) => {
  res.writeHead(200);
  res.end(`ok:${req.url}`);
});

await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const { port } = server.address();

const agent = new https.Agent({ ca: ca.cert, keepAlive: true });

function doReq(mod, opts) {
  return new Promise((resolve) => {
    const req = mod.request(opts, (res) => {
      let body = '';
      res.on('data', (c) => { body += c; });
      res.on('end', () => resolve({ ok: true, status: res.statusCode, body }));
    });
    req.on('error', (err) => resolve({ ok: false, err: err.message }));
    req.end();
  });
}

// Step 1: Warm the shared https.Agent with a normal https.request (no custom checkServerIdentity)
const r1 = await doReq(https, {
  host: '127.0.0.1',
  port,
  servername: 'localhost',
  path: '/warm',
  agent,
});
console.log('[Req 1 - https.request warm-up]', JSON.stringify(r1));

// Step 2: Issue a pinned request via http.request({ protocol: 'https:', agent, checkServerIdentity })
// where checkServerIdentity ALWAYS rejects (simulating a certificate pin mismatch).
let pinCallbackInvoked = false;
const r2 = await doReq(http, {
  protocol: 'https:',
  host: '127.0.0.1',
  port,
  servername: 'localhost',
  path: '/pinned-via-http-request',
  agent,
  checkServerIdentity() {
    pinCallbackInvoked = true;
    return new Error('PIN_MISMATCH_REJECTED');
  },
});

console.log('[Req 2 - http.request with https.Agent + failing checkServerIdentity]', JSON.stringify({
  ...r2,
  pinCallbackInvoked,
}));
console.log(`VERDICT: ${r2.ok ? 'VULNERABLE (http.request reused agent socket/session and SKIPPED checkServerIdentity!)' : 'PATCHED (Agent.prototype.addRequest tagged kPerRequestCheckServerIdentity and rejected)'}`);

agent.destroy();
server.close();
