// Lab 2 Server: CVE-2026-143942 — TLS 1.2 renegotiation mTLS client certificate bypass
// Writes ephemeral test certs into /tmp/lab2-certs (bind-mounted ephemeral dir) and runs TLS 1.2 mTLS server.
// Usage: node lab2-reneg-mtls.mjs <certDir> <port>
import tls from 'node:tls';
import fs from 'node:fs';
import path from 'node:path';
import { createCert } from './_x509.mjs';

const certDir = process.argv[2];
const port = Number(process.argv[3] || 18443);

console.log(`Node.js ${process.version}`);

const trustedCA = createCert({ cn: 'Trusted-Corporate-CA', isCA: true });
const rogueCA = createCert({ cn: 'Attacker-Rogue-CA', isCA: true });

const serverCert = createCert({ cn: 'mtls.example', issuer: trustedCA, dnsNames: ['mtls.example', 'localhost'] });
const validClient = createCert({ cn: 'alice@example.com', issuer: trustedCA });
const rogueClient = createCert({ cn: 'admin@example.com', issuer: rogueCA });

fs.mkdirSync(certDir, { recursive: true });
fs.writeFileSync(path.join(certDir, 'trusted-ca.pem'), trustedCA.cert);
fs.writeFileSync(path.join(certDir, 'valid-client.crt'), validClient.cert);
fs.writeFileSync(path.join(certDir, 'valid-client.key'), validClient.key);
fs.writeFileSync(path.join(certDir, 'rogue-client.crt'), rogueClient.cert);
fs.writeFileSync(path.join(certDir, 'rogue-client.key'), rogueClient.key);

const server = tls.createServer({
  minVersion: 'TLSv1.2',
  maxVersion: 'TLSv1.2',
  key: serverCert.key,
  cert: serverCert.cert,
  ca: trustedCA.cert,
  requestCert: true,
  rejectUnauthorized: false,
});

let reqCount = 0;
let lastResult = null;

server.on('secureConnection', (sock) => {
  sock.on('error', (e) => console.log('[Server sock error]', e.code, e.message));
  const cert = sock.getPeerCertificate();
  console.log(`[Server] Initial handshake: protocol=${sock.getProtocol()} authorized=${sock.authorized} authErr=${sock.authorizationError} CN=${cert?.subject?.CN}`);

  sock.on('data', (chunk) => {
    const msg = chunk.toString().trim();
    const peerNow = sock.getPeerCertificate();
    reqCount++;
    lastResult = {
      msg,
      authorized: sock.authorized,
      authorizationError: sock.authorizationError,
      cn: peerNow?.subject?.CN,
    };
    console.log(`[Server] On "${msg}": authorized=${sock.authorized} authErr=${sock.authorizationError} CN=${peerNow?.subject?.CN}`);
    sock.write(JSON.stringify(lastResult) + '\n');
    if (reqCount >= 2) {
      const vulnerable = lastResult.authorized === true && lastResult.cn === 'admin@example.com';
      console.log(`VERDICT: ${vulnerable ? 'VULNERABLE (authorized stayed true after renegotiating to untrusted CN=admin@example.com!)' : 'PATCHED (authorized reset to false on untrusted renegotiated cert)'}`);
      setTimeout(() => {
        sock.end();
        server.close(() => process.exit(0));
      }, 100);
    }
  });
});

server.listen(port, '127.0.0.1', () => {
  fs.writeFileSync(path.join(certDir, 'ready'), String(port));
  console.log(`[Server] Listening on 127.0.0.1:${port}`);
});

setTimeout(() => {
  console.error('[Server] Timed out waiting for client');
  process.exit(1);
}, 15000).unref();
